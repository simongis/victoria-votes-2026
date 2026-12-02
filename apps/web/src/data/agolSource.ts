/**
 * AGOL results source: the public view vic26election_view (ADR 0004), read-only and anonymous, queried by the
 * schema's layer ids over plain REST so no ArcGIS module loads for data. Today the view holds only the static
 * layers, so statics() and status() are what matter; timeline() is empty when the status row has no snapshot yet
 * (which the shell shows as "no figures yet") and rejects when a read fails, so the caller retries (VE-338).
 */
import {
  LAYERS,
  type CandidateAttributes,
  type DistrictHistoryRow,
  type DistrictStatic,
  type StatusAttributes,
} from '@vic26/schema'
import { coerceBooleans } from './agolBooleans'
import { createAgolBoothSource, timestampLiteral } from './boothSource'
import { parsePointer, pointerIsStale } from './latestPointer'
import { fetchJsonOverHttp, type FetchJson } from './replaySource'
import { enrolmentByDistrict, statewidePct } from '../derive/enrolment'
import { tcpTotalsOf, withTcpTotals } from '../derive/earlyCount'
import { withDistrictWinners } from '../derive/winners'
import type { ResultsSource } from './source'
import type { GeoCollection, SeatHexStatic, Statics, Tick, Timeline } from './types'

/** ADR 0004: the dev view, the default for dev builds. A public build must set VITE_AGOL_VIEW_URL to the live view and the build refuses this one (ADR 0030, productionView.ts). */
export const DEFAULT_VIEW_URL =
  'https://services1.arcgis.com/EUWoecQOUKE3INkz/arcgis/rest/services/vic26election_view/FeatureServer'

interface QueryJson<A> {
  features?: { attributes: A }[]
  exceededTransferLimit?: boolean
  error?: { code: number; message: string }
}

const PAGE = 2000
/** History pages in flight at once (VE-340): enough to hide a phone's round trips, few enough to be polite to AGOL. */
const PARALLEL = 4
/** Only the fields the timeline reads (VE-340): outFields=* also sent the object id on every row. */
const HISTORY_FIELDS: readonly string[] = LAYERS.district_history.fields.map((f) => f.name)
/** With a pointer, still read the AGOL status row this often: the operator can edit it (ADR 0009) without the pointer changing. */
export const CROSS_CHECK_MS = 5 * 60_000

export interface AgolOptions {
  url?: string
  fetchJson?: FetchJson
  pollMs?: number
  /** The static latest.json pointer (ADR 0016). Empty or absent: poll the AGOL status row alone. */
  latestUrl?: string
  now?: () => number
}

export function createAgolSource({
  url = DEFAULT_VIEW_URL,
  fetchJson = fetchJsonOverHttp,
  pollMs = 30_000,
  latestUrl = '',
  now = Date.now,
}: AgolOptions = {}): ResultsSource {
  const query = (layer: number, params: Record<string, string>) =>
    `${url}/${layer}/query?${new URLSearchParams({ where: '1=1', outFields: '*', ...params })}`

  async function rows<A extends object>(layer: number, params: Record<string, string>): Promise<A[]> {
    const out: A[] = []
    // Step by the rows the server actually sent: the live view caps a page at 1000 (maxRecordCount), so stepping by PAGE
    // skipped rows 1000-1999 and froze the timeline at the 6:55 pm file on election night (VE-316).
    for (let offset = 0; ; ) {
      const res = await fetchJson<QueryJson<A>>(
        query(layer, { f: 'json', returnGeometry: 'false', resultOffset: String(offset), resultRecordCount: String(PAGE), ...params }),
      )
      if (res.error) throw new Error(`layer ${layer}: ${res.error.message}`)
      const got = res.features ?? []
      out.push(...got.map((f) => coerceBooleans(layer, f.attributes)))
      if (!res.exceededTransferLimit || got.length === 0) return out
      offset += got.length
    }
  }

  /**
   * The schema's history fields that this view's layer actually has, read once from the layer's description. AGOL
   * rejects a whole query for one unknown outField. The first live view's history has no elected_party or tcp_total
   * (ADR 0036); vic26election_live_view_v2 adds tcp_total (VE-358). Asked alongside the count, so it costs no extra round
   * trip. If the description cannot be read, '*'.
   */
  let historyFieldsP: Promise<string> | null = null
  function historyFields(): Promise<string> {
    historyFieldsP ??= fetchJson<{ fields?: { name: string }[] }>(`${url}/${LAYERS.district_history.id}?f=json`)
      .then((d) => {
        const has = new Set((d.fields ?? []).map((f) => f.name))
        const out = HISTORY_FIELDS.filter((f) => has.has(f))
        return out.includes('snapshot_at') && out.includes('district_id') ? out.join(',') : '*'
      })
      .catch(() => {
        historyFieldsP = null
        return '*'
      })
    return historyFieldsP
  }

  /** Whether this view's history serves tcp_total (VE-358). Unknown ('*', the description unread) counts as no. */
  const historyServesTcp = (): Promise<boolean> => historyFields().then((f) => f.split(',').includes('tcp_total'))

  /**
   * VE-340: the night's history is thousands of rows, and reading the 1000-row pages one after another took about 19 round
   * trips on a phone. Ask for the count alongside the first page, then fetch the rest a few at a time, stepping by the rows
   * the first page actually held (VE-316). Any failed page throws, so the caller keeps what it had and retries (VE-338).
   * A short page or a count that moved between reads is finished one page at a time, so no row is skipped.
   */
  async function historyRows(where: string): Promise<DistrictHistoryRow[]> {
    const layer = LAYERS.district_history.id
    const countP = fetchJson<{ count?: number; error?: { message: string } }>(query(layer, { f: 'json', returnCountOnly: 'true', where }))
      .then((r) => (typeof r.count === 'number' ? r.count : null))
      .catch(() => null)
    // A stable order, or offset paging can repeat or skip rows.
    const params = { where, outFields: await historyFields(), orderByFields: 'snapshot_at,district_id' }
    const page = async (offset: number) => {
      const res = await fetchJson<QueryJson<DistrictHistoryRow>>(
        query(layer, { f: 'json', returnGeometry: 'false', resultOffset: String(offset), resultRecordCount: String(PAGE), ...params }),
      )
      if (res.error) throw new Error(`layer ${layer}: ${res.error.message}`)
      return { got: (res.features ?? []).map((f) => coerceBooleans(layer, f.attributes)), more: res.exceededTransferLimit === true }
    }
    const first = await page(0)
    const out = [...first.got]
    if (!first.more || first.got.length === 0) return out
    const step = first.got.length
    const count = await countP
    if (count === null) {
      // No count (an older service, or the count read failed): one page after another, as before.
      for (let offset = step; ; ) {
        const p = await page(offset)
        out.push(...p.got)
        if (!p.more || p.got.length === 0) return out
        offset += p.got.length
      }
    }
    const offsets: number[] = []
    for (let o = step; o < count; o += step) offsets.push(o)
    for (let i = 0; i < offsets.length; i += PARALLEL) {
      const batch = await Promise.all(offsets.slice(i, i + PARALLEL).map(async (o) => ({ o, ...(await page(o)) })))
      for (const b of batch) {
        // Every page but the last is a full one. A short page or a count that moved (rows appended between reads) would
        // leave a gap or a repeat, so fail the read and let the retry start clean.
        if (b.got.length !== Math.min(step, count - b.o)) throw new Error(`layer ${layer}: history paging moved at offset ${b.o}`)
        out.push(...b.got)
      }
    }
    return out
  }

  /**
   * ADR 0043 (VE-354): the pair's 2CP votes per district for one snapshot. VE-358: when the view's history serves tcp_total,
   * they come from that snapshot's history rows (88 rows), the same figures every past tick carries, so the newest tick cannot
   * read differently from the one before. Otherwise, or when that read is empty or fails, they are summed from the candidates
   * layer (about 750 rows), which holds the present only. One read per snapshot, shared by latest() and timeline(). Null when
   * every read fails or the candidates are not on this snapshot (a publish in progress): coverage is then unknown, never
   * guessed, and a null is not remembered, so the next call tries again.
   */
  async function historyTcpTotals(snapshotId: string): Promise<Map<number, number> | null> {
    if (!(await historyServesTcp())) return null
    try {
      const list = await rows<Pick<DistrictHistoryRow, 'district_id' | 'tcp_total' | 'snapshot_id'>>(LAYERS.district_history.id, {
        where: `snapshot_id='${snapshotId.replace(/'/g, "''")}'`,
        outFields: 'district_id,tcp_total,snapshot_id',
      })
      if (list.length === 0 || list.some((r) => r.snapshot_id !== snapshotId)) return null
      // A null tcp_total is a seat with no 2CP pair: it stays unknown, as in tcpTotalsOf.
      return tcpTotalsOf(list.map((r) => ({ district_id: r.district_id, tcp_votes: r.tcp_total })))
    } catch {
      return null
    }
  }
  const candidateTcpTotals = (snapshotId: string): Promise<Map<number, number> | null> =>
    rows<Pick<CandidateAttributes, 'district_id' | 'tcp_votes' | 'snapshot_id'>>(LAYERS.candidates.id, { outFields: 'district_id,tcp_votes,snapshot_id' })
      .then((list) => (list.length > 0 && list.every((c) => c.snapshot_id === snapshotId) ? tcpTotalsOf(list) : null))
      .catch(() => null)
  let tcpTotalsMemo: { snapshotId: string; p: Promise<Map<number, number> | null> } | null = null
  function tcpTotals(snapshotId: string): Promise<Map<number, number> | null> {
    if (tcpTotalsMemo?.snapshotId === snapshotId) return tcpTotalsMemo.p
    const p = historyTcpTotals(snapshotId).then((h) => h ?? candidateTcpTotals(snapshotId))
    const memo = { snapshotId, p }
    tcpTotalsMemo = memo
    void p.then((v) => {
      if (v === null && tcpTotalsMemo === memo) tcpTotalsMemo = null
    })
    return p
  }

  const geojson = async <P extends object,>(layer: number): Promise<GeoCollection<P>> => {
    const res = await fetchJson<GeoCollection<P> & { error?: { message: string } }>(query(layer, { f: 'geojson', outSR: '4326' }))
    if (res.error) throw new Error(`layer ${layer}: ${res.error.message}`)
    for (const f of res.features ?? []) if (f.properties) f.properties = coerceBooleans(layer, f.properties)
    return res
  }

  let staticsP: Promise<Statics> | null = null
  let lastRow: StatusAttributes | null = null
  let lastRowAt = 0
  let fellBack = false
  /** History rows read so far, by snapshot and seat, and the newest snapshot_at among them (VE-340). */
  const held = new Map<string, DistrictHistoryRow>()
  let heldAt: number | null = null

  // Null when the table has no row: the live view holds statics only until ingest's first live publish, so an empty
  // table is the expected state before results, not a fault (VE-233). The caller decides what an empty read means.
  async function agolStatus(): Promise<StatusAttributes | null> {
    const [row] = await rows<StatusAttributes>(LAYERS.status.id, {})
    if (!row) return null
    lastRow = row
    lastRowAt = now()
    return row
  }

  /** The pointer is only a cheap "anything new?" check; the full status row still comes from AGOL. */
  async function pointerSaysUnchanged(): Promise<boolean> {
    try {
      const p = parsePointer(await fetchJson<unknown>(latestUrl))
      if (!p || pointerIsStale(p, now())) {
        fellBack = true
        return false
      }
      fellBack = false
      return lastRow !== null && lastRow.snapshot_id === p.snapshotId && lastRow.state === p.state && now() - lastRowAt < CROSS_CHECK_MS
    } catch {
      fellBack = true
      return false
    }
  }

  return {
    kind: 'agol',
    pollMs,
    note: null,
    // The same ceiling as the timeline's: booth history is read only up to the status row (VE-163).
    booths: createAgolBoothSource({ url, fetchJson, confirmedAt: async () => (lastRow ?? (await agolStatus()))?.snapshot_at ?? null }),

    statics() {
      staticsP ??= Promise.all([
        geojson<DistrictStatic>(LAYERS.districts.id),
        geojson<SeatHexStatic>(LAYERS.seat_hexes.id),
      ]).then(([districts, seatHexes]) => ({
        districts,
        seatHexes,
        districtById: new Map(districts.features.map((f) => [f.properties.district_id, f.properties])),
      }))
      staticsP.catch(() => (staticsP = null))
      return staticsP
    },

    fallback: () => fellBack,

    async status() {
      if (latestUrl && (await pointerSaysUnchanged())) return lastRow!
      return agolStatus()
    },

    async latest(): Promise<Timeline | null> {
      // VE-340: the headline, tally and map need only the newest figures, which the districts layer holds (88 rows, one
      // read), so a phone draws them long before the night's history (6,000 rows or more) arrives. Null when there is no
      // confirmed snapshot, or the layer is not on the status row's snapshot (a publish in progress): wait for history then.
      const st = lastRow ?? (await agolStatus())
      if (!st || st.snapshot_id === null || st.snapshot_at === null) return null
      // Start the history layer's description now, so tcpTotals() below need not wait a round trip for it.
      void historyFields()
      const fields = HISTORY_FIELDS.filter((f) => f !== 'snapshot_at' && f !== 'tcp_total')
      const got = await rows<Omit<DistrictHistoryRow, 'snapshot_at' | 'tcp_total'>>(LAYERS.districts.id, { outFields: fields.join(',') })
      if (got.length === 0 || got.some((r) => r.snapshot_id !== st.snapshot_id)) return null
      const snapshotId = st.snapshot_id
      const snapshotAt = st.snapshot_at
      const [statics, totals] = await Promise.all([this.statics(), tcpTotals(snapshotId)])
      const stamped: DistrictHistoryRow[] = got.map((r) => ({ ...r, snapshot_at: snapshotAt, tcp_total: null }))
      const now = totals ? withTcpTotals(stamped, totals) : stamped
      const enrolment = enrolmentByDistrict(now, statics.districtById.values())
      const countedPct = typeof st.votes_counted_pct === 'number' ? st.votes_counted_pct : statewidePct(now, enrolment)
      return { ticks: [{ snapshotId, snapshotAt, countedPct, synthetic: false }], rows: [now], enrolment, historyPending: true }
    },

    async timeline(): Promise<Timeline> {
      // Timeline, Rewind and the sparkline all read this one bounded set. History is written before the status row
      // (hard rule 5), so after a part-failed publish the layer holds rows for a snapshot status has not confirmed: read
      // only up to the status row's snapshot_at, and drop anything beyond it that comes back anyway (VE-163).
      // VE-338: a failed read rejects. It used to return an empty timeline, which useResults took as "loaded" and then did
      // not re-fetch until the next snapshot (5 minutes or more), leaving the page on "Waiting for the first figures".
      // Rejecting leaves the caller's held stamp unset, so the poll loop retries within seconds.
      const confirmed = (lastRow ?? (await agolStatus()))?.snapshot_at
      if (confirmed === null || confirmed === undefined) return { ticks: [], rows: [] }
      const upTo = `snapshot_at <= ${timestampLiteral(Math.ceil(confirmed / 1000) * 1000)}`
      // VE-340: after the first load only the newest held snapshot and anything after it are read, so a new snapshot costs
      // about 176 rows, not the whole night again. Re-reading the newest held one (>=) means an ingest re-run of it (same
      // snapshot, new ingested_at) replaces its rows: they are keyed by snapshot and seat. A failed read throws before anything is merged.
      const where = heldAt === null ? upTo : `snapshot_at >= ${timestampLiteral(heldAt)} AND ${upTo}`
      const fresh = (await historyRows(where)).filter((r) => r.snapshot_at <= confirmed)
      for (const r of fresh) {
        held.set(`${r.snapshot_id}|${r.district_id}`, r)
        if (heldAt === null || r.snapshot_at > heldAt) heldAt = r.snapshot_at
      }
      const all = [...held.values()].filter((r) => r.snapshot_at <= confirmed)
      const statics = await this.statics()
      // VE-247: the layer's static enrolment is the 2022 baseline, so the statewide figure uses each seat's 2026 enrolment
      // worked back from its own pct_counted (votes-weighted), and the newest tick takes the status row's votes_counted_pct
      // itself when it is for the same snapshot, so the headline cannot differ from what ingest published.
      const enrolment = enrolmentByDistrict(all, statics.districtById.values())
      const bySnapshot = new Map<string, DistrictHistoryRow[]>()
      for (const r of all) {
        const list = bySnapshot.get(r.snapshot_id)
        if (list) list.push(r)
        else bySnapshot.set(r.snapshot_id, [r])
      }
      const groups = [...bySnapshot.values()].sort((a, b) => a[0]!.snapshot_at - b[0]!.snapshot_at)
      // ADR 0043, VE-358: a view whose history serves tcp_total (vic26election_live_view_v2) already has it on every tick.
      // Otherwise the current tick takes its 2CP votes from the candidates layer, which holds the present only, and past ticks
      // stay unknown. Best effort, like the winners below.
      if (groups.length > 0 && !(await historyServesTcp())) {
        const last = groups[groups.length - 1]!
        const totals = await tcpTotals(last[0]!.snapshot_id)
        if (totals) groups[groups.length - 1] = withTcpTotals(last, totals)
      }
      // ADR 0036: the live view's history has no elected_party, so the current tick takes the winners from the districts
      // layer (which does). Best effort: a failed read leaves the history rows as they are (the 2CP fallback applies).
      if (groups.length > 0) {
        try {
          const now = await rows<{ district_id: number; elected_party: DistrictHistoryRow['elected_party'] }>(LAYERS.districts.id, {
            outFields: 'district_id,elected_party',
          })
          groups[groups.length - 1] = withDistrictWinners(groups[groups.length - 1]!, now)
        } catch {
          /* keep the history rows */
        }
      }
      const status = lastRow
      const ticks: Tick[] = groups.map((g) => ({
        snapshotId: g[0]!.snapshot_id,
        snapshotAt: g[0]!.snapshot_at,
        countedPct:
          status && status.snapshot_id === g[0]!.snapshot_id && typeof status.votes_counted_pct === 'number'
            ? status.votes_counted_pct
            : statewidePct(g, enrolment),
        synthetic: false,
      }))
      return { ticks, rows: groups, enrolment }
    },

    async candidates(snapshotId: string, districtId: number) {
      // The candidates layer holds the current snapshot only, so a past tick gets nothing rather than today's figures.
      try {
        const list = await rows<CandidateAttributes>(LAYERS.candidates.id, { where: `district_id=${Math.trunc(districtId)}` })
        return list.every((c) => c.snapshot_id === snapshotId) ? list : null
      } catch {
        return null
      }
    },

    async allCandidates(snapshotId: string) {
      // About 750 rows over one or two pages, only the fields the share needs. Same current-snapshot-only rule as above.
      try {
        const list = await rows<CandidateAttributes>(LAYERS.candidates.id, { where: '1=1', outFields: 'district_id,affiliation_name,fp_pct,snapshot_id' })
        return list.length > 0 && list.every((c) => c.snapshot_id === snapshotId) ? list : null
      } catch {
        return null
      }
    },
  }
}

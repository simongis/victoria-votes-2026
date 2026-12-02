import { describe, expect, it } from 'vitest'
import { createAgolSource } from './agolSource'

/**
 * VE-340: a fake AGOL view that behaves like the live one where it matters for history paging: a page holds at most 1000
 * rows whatever is asked for (maxRecordCount), returnCountOnly answers the count, and the where clause's snapshot_at
 * bounds are applied (whole-second literals, as the service compares them).
 */
const URL_ = 'https://example.test/FeatureServer'
const CAP = 1000
const T0 = Date.UTC(2026, 10, 28, 8, 0, 0)
const MIN = 60_000
const SEATS = 88

type Row = Record<string, unknown> & { snapshot_id: string; snapshot_at: number; district_id: number }

const historyRow = (snap: number, d: number): Row => ({
  snapshot_id: `s${snap}`,
  snapshot_at: T0 + snap * MIN,
  district_id: d,
  fp_total: 100 * (snap + 1),
  pct_counted: snap + 1,
  status: 'counting',
})

const ALL_FIELDS = ['snapshot_id', 'snapshot_at', 'district_id', 'pct_counted', 'pct_booths', 'fp_ALP', 'fp_total', 'lead_party', 'tcp_party_a', 'tcp_party_b', 'tcp_pct_a', 'tcp_withheld', 'changed_hands', 'status', 'elected_party', 'tcp_total']

/** `fields`: what the view's history layer has. The live view has no elected_party or tcp_total (ADR 0036), and AGOL rejects the whole query for an unknown outField. */
function fakeAgol(snapshots: number, fields: readonly string[] = ALL_FIELDS) {
  const history: Row[] = []
  const addSnapshot = (snap: number) => {
    for (let d = 1; d <= SEATS; d++) history.push(historyRow(snap, d))
    status = { state: 'live', data_mode: 'live', snapshot_id: `s${snap}`, snapshot_at: T0 + snap * MIN, votes_counted_pct: snap + 1 }
  }
  let status: Record<string, unknown> = {}
  for (let s = 0; s < snapshots; s++) addSnapshot(s)
  const failOffsets = new Set<number>()
  const seen: URL[] = []
  const lit = (s: string) => Date.parse(`${s.replace(' ', 'T')}Z`)

  const fetchJson = async <T,>(href: string): Promise<T> => {
    const u = new URL(href)
    seen.push(u)
    const p = u.searchParams
    if (u.pathname.endsWith('/5')) return { name: 'district_history', fields: ['OBJECTID', ...fields].map((name) => ({ name })) } as T
    const layer = u.pathname.split('/').at(-2)
    if (layer === '7') return { features: [{ attributes: status }] } as T
    if (layer === '0' && p.get('f') === 'geojson') {
      return { type: 'FeatureCollection', features: Array.from({ length: SEATS }, (_, i) => ({ properties: { district_id: i + 1, enrolment: 10_000 } })) } as T
    }
    if (layer === '1') return { type: 'FeatureCollection', features: [] } as T
    if (layer === '0') {
      const s = status as { snapshot_id: string }
      return { features: Array.from({ length: SEATS }, (_, i) => ({ attributes: { district_id: i + 1, elected_party: null, snapshot_id: s.snapshot_id, fp_total: 5, pct_counted: 1, status: 'counting' } })) } as T
    }
    if (layer !== '5') throw new Error(`HTTP 400 layer ${layer}`)
    const where = p.get('where') ?? ''
    const gt = /snapshot_at >=? TIMESTAMP '([^']+)'/.exec(where)
    const le = /snapshot_at <= TIMESTAMP '([^']+)'/.exec(where)
    const match = history
      .filter((r) => (!gt || r.snapshot_at >= lit(gt[1]!)) && (!le || r.snapshot_at <= lit(le[1]!)))
      .sort((a, b) => a.snapshot_at - b.snapshot_at || a.district_id - b.district_id)
    if (p.get('returnCountOnly') === 'true') return { count: match.length } as T
    const offset = Number(p.get('resultOffset') ?? 0)
    if (failOffsets.has(offset)) {
      failOffsets.delete(offset)
      throw new Error('HTTP 504')
    }
    const n = Math.min(CAP, Number(p.get('resultRecordCount') ?? CAP))
    const page = match.slice(offset, offset + n)
    const asked = (p.get('outFields') ?? '*').split(',')
    if (asked[0] !== '*' && asked.some((f) => !fields.includes(f))) return { error: { code: 400, message: "'outFields' parameter is invalid" } } as T
    const pick = (r: Row) => (asked[0] === '*' ? r : Object.fromEntries(asked.map((f) => [f, r[f] ?? null])))
    return { features: page.map((r) => ({ attributes: pick(r) })), exceededTransferLimit: offset + page.length < match.length } as T
  }
  return { fetchJson, seen, failOffsets, addSnapshot, history }
}

const historyReads = (seen: URL[]) => seen.filter((u) => u.pathname.endsWith('/5/query') && u.searchParams.get('returnCountOnly') !== 'true')

describe('district history paging (VE-340)', () => {
  it('reads every row past the 1000-row page cap, in parallel pages after the count, with only the timeline fields', async () => {
    const agol = fakeAgol(69) // 6,072 rows, as on the live view
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    const t = await src.timeline()
    expect(t.ticks).toHaveLength(69)
    expect(t.rows.every((g) => g.length === SEATS)).toBe(true)
    const reads = historyReads(agol.seen)
    expect(reads).toHaveLength(7)
    // Stepped by the rows the server sent (1000), never by the 2000 asked for (VE-316).
    expect(reads.map((u) => Number(u.searchParams.get('resultOffset'))).sort((a, b) => a - b)).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000])
    expect(reads[0]!.searchParams.get('outFields')).not.toBe('*')
    expect(reads[0]!.searchParams.get('outFields')).toContain('snapshot_at')
  })

  it('asks only for timeline fields the view has: the live view lacks elected_party and tcp_total (ADR 0036)', async () => {
    const agol = fakeAgol(12, ALL_FIELDS.filter((f) => f !== 'elected_party' && f !== 'tcp_total'))
    const t = await createAgolSource({ url: URL_, fetchJson: agol.fetchJson }).timeline()
    expect(t.ticks).toHaveLength(12)
    const out = historyReads(agol.seen)[0]!.searchParams.get('outFields')!.split(',')
    expect(out).not.toContain('elected_party')
    expect(out).not.toContain('OBJECTID')
    expect(out).toContain('fp_ALP')
  })

  it('rejects when a page fails, then a retry reads the whole set', async () => {
    const agol = fakeAgol(30)
    agol.failOffsets.add(2000)
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    await expect(src.timeline()).rejects.toThrow(/504/)
    const t = await src.timeline()
    expect(t.ticks).toHaveLength(30)
    expect(t.rows.flat()).toHaveLength(30 * SEATS)
  })

  it('after the first load reads only rows newer than the last one it holds, still bounded by the status row', async () => {
    const agol = fakeAgol(30)
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    await src.status()
    await src.timeline()
    agol.seen.length = 0
    agol.addSnapshot(30)
    await src.status()
    const t = await src.timeline()
    expect(t.ticks).toHaveLength(31)
    expect(t.ticks.at(-1)!.snapshotId).toBe('s30')
    expect(t.rows.flat()).toHaveLength(31 * SEATS)
    const reads = historyReads(agol.seen)
    expect(reads).toHaveLength(1)
    const where = reads[0]!.searchParams.get('where')!
    expect(where).toContain("snapshot_at >= TIMESTAMP '2026-11-28 08:29:00'")
    expect(where).toContain("snapshot_at <= TIMESTAMP '2026-11-28 08:30:00'")
  })

  it('a failed incremental read rejects and leaves the held rows for the retry', async () => {
    const agol = fakeAgol(5)
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    await src.status()
    await src.timeline()
    agol.addSnapshot(5)
    agol.failOffsets.add(0)
    await src.status()
    await expect(src.timeline()).rejects.toThrow(/504/)
    const t = await src.timeline()
    expect(t.ticks.map((x) => x.snapshotId)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5'])
  })
})

describe('latest figures before history (VE-340)', () => {
  it('builds a one-tick timeline from the districts layer, marked as waiting for history', async () => {
    const agol = fakeAgol(3)
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    await src.status()
    const t = (await src.latest!())!
    expect(t.historyPending).toBe(true)
    expect(t.ticks).toEqual([{ snapshotId: 's2', snapshotAt: T0 + 2 * MIN, countedPct: 3, synthetic: false }])
    expect(t.rows[0]).toHaveLength(SEATS)
    expect(t.rows[0]![0]!.snapshot_at).toBe(T0 + 2 * MIN)
    // VE-358: a view whose history serves tcp_total gives the newest tick its 2CP votes from that one snapshot's rows
    // (one seat each), never the night's whole history.
    const reads = historyReads(agol.seen)
    expect(reads.map((u) => [u.searchParams.get('where'), u.searchParams.get('outFields')])).toEqual([["snapshot_id='s2'", 'district_id,tcp_total,snapshot_id']])
  })

  it('gives nothing when the districts layer is not yet on the status row snapshot', async () => {
    const agol = fakeAgol(3)
    const src = createAgolSource({ url: URL_, fetchJson: agol.fetchJson })
    await src.status()
    agol.addSnapshot(3) // districts layer moves on, the held status row still says s2
    expect(await src.latest!()).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { createAgolSource } from './agolSource'

/**
 * ADR 0043 (VE-354): on a view whose history has no tcp_total (the first live view), the current tick takes each seat's 2CP
 * votes from the candidates layer, once per snapshot. A failed or out-of-step read leaves coverage unknown (never a guess).
 */
const URL_ = 'https://example.test/FeatureServer'
const AT = Date.UTC(2026, 11, 2, 1, 0, 0)

function view(opts: { candidateSnapshot?: string; candidatesFail?: boolean } = {}) {
  const seen: URL[] = []
  const fetchJson = async <T,>(href: string): Promise<T> => {
    const u = new URL(href)
    seen.push(u)
    const layer = u.pathname.split('/').at(-2)
    const isLayerInfo = /\/\d+$/.test(u.pathname)
    if (isLayerInfo) return { fields: [] } as T
    if (layer === '7') return { features: [{ attributes: { state: 'live', data_mode: 'live', snapshot_id: 's1', snapshot_at: AT, votes_counted_pct: 20 } }] } as T
    if (layer === '0' && u.searchParams.get('f') === 'geojson') {
      return { type: 'FeatureCollection', features: [1, 2].map((d) => ({ properties: { district_id: d, enrolment: 50_000 } })) } as T
    }
    if (layer === '1') return { type: 'FeatureCollection', features: [] } as T
    if (layer === '0') return { features: [1, 2].map((d) => ({ attributes: { district_id: d, snapshot_id: 's1', fp_total: 1_000, pct_counted: 2, status: 'counting' } })) } as T
    if (layer === '4') {
      if (opts.candidatesFail) throw new Error('HTTP 500')
      const sid = opts.candidateSnapshot ?? 's1'
      return {
        features: [
          { attributes: { district_id: 1, tcp_votes: 2_000, snapshot_id: sid } },
          { attributes: { district_id: 1, tcp_votes: 1_361, snapshot_id: sid } },
          { attributes: { district_id: 1, tcp_votes: null, snapshot_id: sid } },
          { attributes: { district_id: 2, tcp_votes: 0, snapshot_id: sid } },
        ],
      } as T
    }
    if (layer === '5') return { features: [1, 2].map((d) => ({ attributes: { snapshot_id: 's1', snapshot_at: AT, district_id: d, fp_total: 1_000, pct_counted: 2, status: 'counting' } })) } as T
    throw new Error(`HTTP 400 layer ${layer}`)
  }
  return { fetchJson, seen }
}

const candidateReads = (seen: URL[]) => seen.filter((u) => u.pathname.endsWith('/4/query'))

describe('2CP votes from the candidates layer (ADR 0043)', () => {
  it('latest() stamps each seat with the sum of its pair votes', async () => {
    const v = view()
    const t = await createAgolSource({ url: URL_, fetchJson: v.fetchJson }).latest!()
    expect(t?.rows[0]!.map((r) => [r.district_id, r.tcp_total])).toEqual([[1, 3_361], [2, null]])
  })

  it('timeline() stamps the newest tick, and the candidates are read once for both calls', async () => {
    const v = view()
    const src = createAgolSource({ url: URL_, fetchJson: v.fetchJson })
    await src.latest!()
    const t = await src.timeline()
    expect(t.rows.at(-1)!.map((r) => r.tcp_total ?? null)).toEqual([3_361, null])
    expect(candidateReads(v.seen)).toHaveLength(1)
    expect(candidateReads(v.seen)[0]!.searchParams.get('outFields')).toBe('district_id,tcp_votes,snapshot_id')
  })

  it('leaves coverage unknown when the candidates are on another snapshot', async () => {
    const v = view({ candidateSnapshot: 's2' })
    const t = await createAgolSource({ url: URL_, fetchJson: v.fetchJson }).latest!()
    expect(t?.rows[0]!.every((r) => r.tcp_total === null)).toBe(true)
  })

  it('leaves coverage unknown, and still returns the figures, when the candidates read fails; the next call tries again', async () => {
    const v = view({ candidatesFail: true })
    const src = createAgolSource({ url: URL_, fetchJson: v.fetchJson })
    const t = await src.latest!()
    expect(t?.rows[0]).toHaveLength(2)
    expect(t?.rows[0]!.every((r) => r.tcp_total === null)).toBe(true)
    await src.timeline()
    expect(candidateReads(v.seen).length).toBe(2)
  })
})

/**
 * VE-358: vic26election_live_view_v2 serves district_history.tcp_total, so every tick carries the VEC's own 2CP votes and
 * the early-count rule (ADR 0043) reads the same at the newest tick as at the one before. The candidates layer is only a
 * fallback, for a view whose history lacks the field.
 */
function v2View(opts: { historyFields?: string[]; snapshotRows?: 'empty' | 'fail' } = {}) {
  const seen: URL[] = []
  const T0 = AT - 5 * 60_000
  const hist = [
    { snapshot_id: 's0', snapshot_at: T0, district_id: 1, fp_total: 900, pct_counted: 2, status: 'counting', tcp_total: 300 },
    { snapshot_id: 's0', snapshot_at: T0, district_id: 2, fp_total: 900, pct_counted: 2, status: 'counting', tcp_total: null },
    { snapshot_id: 's1', snapshot_at: AT, district_id: 1, fp_total: 1_000, pct_counted: 2, status: 'counting', tcp_total: 3_361 },
    { snapshot_id: 's1', snapshot_at: AT, district_id: 2, fp_total: 1_000, pct_counted: 2, status: 'counting', tcp_total: null },
  ]
  const fields = opts.historyFields ?? ['snapshot_id', 'snapshot_at', 'district_id', 'fp_total', 'pct_counted', 'status', 'tcp_total']
  const fetchJson = async <T,>(href: string): Promise<T> => {
    const u = new URL(href)
    seen.push(u)
    const layer = u.pathname.split('/').at(-2)
    if (/\/5$/.test(u.pathname)) return { fields: fields.map((name) => ({ name })) } as T
    if (/\/\d+$/.test(u.pathname)) return { fields: [] } as T
    if (layer === '7') return { features: [{ attributes: { state: 'live', data_mode: 'live', snapshot_id: 's1', snapshot_at: AT, votes_counted_pct: 20 } }] } as T
    if (layer === '0' && u.searchParams.get('f') === 'geojson') {
      return { type: 'FeatureCollection', features: [1, 2].map((d) => ({ properties: { district_id: d, enrolment: 50_000 } })) } as T
    }
    if (layer === '1') return { type: 'FeatureCollection', features: [] } as T
    if (layer === '0') return { features: [1, 2].map((d) => ({ attributes: { district_id: d, snapshot_id: 's1', fp_total: 1_000, pct_counted: 2, status: 'counting' } })) } as T
    if (layer === '4') {
      return {
        features: [
          { attributes: { district_id: 1, tcp_votes: 9_000, snapshot_id: 's1' } },
          { attributes: { district_id: 2, tcp_votes: 9_000, snapshot_id: 's1' } },
        ],
      } as T
    }
    if (layer === '5') {
      if (u.searchParams.get('returnCountOnly') === 'true') return { count: hist.length } as T
      const where = u.searchParams.get('where') ?? ''
      const outFields = (u.searchParams.get('outFields') ?? '*').split(',')
      if (outFields.some((f) => f !== '*' && !fields.includes(f))) return { error: { code: 400, message: 'Invalid field' } } as T
      const m = /snapshot_id\s*=\s*'([^']*)'/.exec(where)
      if (m) {
        if (opts.snapshotRows === 'fail') throw new Error('HTTP 500')
        if (opts.snapshotRows === 'empty') return { features: [] } as T
      }
      const picked = m ? hist.filter((r) => r.snapshot_id === m[1]) : hist
      const shaped = picked.map((r) => {
        const out: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(r)) if (fields.includes(k) && (outFields.includes('*') || outFields.includes(k))) out[k] = v
        return { attributes: out }
      })
      return { features: shaped } as T
    }
    throw new Error(`HTTP 400 layer ${layer}`)
  }
  return { fetchJson, seen }
}

const snapshotHistoryReads = (seen: URL[]) => seen.filter((u) => u.pathname.endsWith('/5/query') && /snapshot_id\s*=/.test(u.searchParams.get('where') ?? ''))

describe('2CP votes from the history layer when the view serves them (VE-358)', () => {
  it('timeline() takes every tick from history and reads no candidates', async () => {
    const v = v2View()
    const t = await createAgolSource({ url: URL_, fetchJson: v.fetchJson }).timeline()
    expect(t.rows.map((g) => g.map((r) => r.tcp_total))).toEqual([[300, null], [3_361, null]])
    expect(candidateReads(v.seen)).toHaveLength(0)
  })

  it('latest() takes the newest tick from history for the status snapshot, not the candidates layer', async () => {
    const v = v2View()
    const t = await createAgolSource({ url: URL_, fetchJson: v.fetchJson }).latest!()
    expect(t?.rows[0]!.map((r) => [r.district_id, r.tcp_total])).toEqual([[1, 3_361], [2, null]])
    expect(candidateReads(v.seen)).toHaveLength(0)
    const reads = snapshotHistoryReads(v.seen)
    expect(reads).toHaveLength(1)
    expect(reads[0]!.searchParams.get('where')).toBe("snapshot_id='s1'")
  })

  it('latest() then timeline() agree on the newest tick', async () => {
    const v = v2View()
    const src = createAgolSource({ url: URL_, fetchJson: v.fetchJson })
    const first = await src.latest!()
    const full = await src.timeline()
    expect(full.rows.at(-1)!.map((r) => r.tcp_total)).toEqual(first!.rows[0]!.map((r) => r.tcp_total))
  })

  it('falls back to the candidates layer for the newest tick when the history layer lacks tcp_total', async () => {
    const v = v2View({ historyFields: ['snapshot_id', 'snapshot_at', 'district_id', 'fp_total', 'pct_counted', 'status'] })
    const src = createAgolSource({ url: URL_, fetchJson: v.fetchJson })
    const t = await src.timeline()
    expect(t.rows.map((g) => g.map((r) => r.tcp_total ?? null))).toEqual([[null, null], [9_000, 9_000]])
    const l = await src.latest!()
    expect(l?.rows[0]!.map((r) => r.tcp_total)).toEqual([9_000, 9_000])
    expect(candidateReads(v.seen)).toHaveLength(1)
    expect(snapshotHistoryReads(v.seen)).toHaveLength(0)
  })

  it('latest() falls back to the candidates layer when the history read for the snapshot is empty or fails', async () => {
    for (const snapshotRows of ['empty', 'fail'] as const) {
      const v = v2View({ snapshotRows })
      const t = await createAgolSource({ url: URL_, fetchJson: v.fetchJson }).latest!()
      expect(t?.rows[0]!.map((r) => r.tcp_total)).toEqual([9_000, 9_000])
      expect(candidateReads(v.seen)).toHaveLength(1)
    }
  })
})

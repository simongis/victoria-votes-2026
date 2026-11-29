import { describe, expect, it } from 'vitest'
import type { Timeline } from '../data/types'
import { loadFigures, readStatusOutcome } from './useResults'

describe('loadFigures (VE-340)', () => {
  const tl = (n: number, pending = false): Timeline => ({
    ticks: Array.from({ length: n }, (_, i) => ({ snapshotId: `s${i}`, snapshotAt: i, countedPct: i, synthetic: false })),
    rows: [],
    ...(pending ? { historyPending: true } : {}),
  })

  it('shows the latest figures first, then the full history, on the first load', async () => {
    const shown: Timeline[] = []
    const full = await loadFigures({ latest: async () => tl(1, true), timeline: async () => tl(5) }, false, (t) => shown.push(t))
    expect(shown.map((t) => t.ticks.length)).toEqual([1])
    expect(full.ticks).toHaveLength(5)
  })

  it('skips the latest read once history is held: a new snapshot is a small incremental read anyway', async () => {
    let asked = 0
    const shown: Timeline[] = []
    await loadFigures({ latest: async () => (asked++, tl(1, true)), timeline: async () => tl(6) }, true, (t) => shown.push(t))
    expect(asked).toBe(0)
    expect(shown).toEqual([])
  })

  it('a failed latest read does not stop the history read, and a failed history read still rejects (VE-338)', async () => {
    const shown: Timeline[] = []
    await expect(loadFigures({ latest: () => Promise.reject(new Error('x')), timeline: async () => tl(2) }, false, (t) => shown.push(t))).resolves.toBeTruthy()
    await expect(loadFigures({ latest: async () => tl(1, true), timeline: () => Promise.reject(new Error('boom')) }, false, (t) => shown.push(t))).rejects.toThrow(/boom/)
    expect(shown).toHaveLength(1)
  })

  it('works with a source that has no latest()', async () => {
    expect((await loadFigures({ timeline: async () => tl(3) }, false, () => {})).ticks).toHaveLength(3)
  })
})

describe('readStatusOutcome (VE-233)', () => {
  it('treats no row before any row was seen as the quiet before-results state, not an error', () => {
    expect(readStatusOutcome(null, false)).toBe('no-row-yet')
  })

  it('treats no row after a row was seen as a failed read, so hold last good applies (hard rule 5)', () => {
    expect(readStatusOutcome(null, true)).toBe('failed')
  })

  it('treats a readable row as a row', () => {
    expect(readStatusOutcome({ state: 'live', data_mode: 'live', snapshot_id: null }, false)).toBe('row')
  })

  it('treats a malformed row as a failed read', () => {
    expect(readStatusOutcome({ state: 'on' }, false)).toBe('failed')
  })
})

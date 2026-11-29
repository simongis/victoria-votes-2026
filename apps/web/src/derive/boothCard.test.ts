import { describe, expect, it } from 'vitest'
import type { PartyBucket } from '@vic26/schema'
import type { BoothBase, BoothFp, BoothRow, BoothStatic } from '../components/booths/model'
import type { BoothDot } from '../components/booths/dots'
import { boothCard, boothChip, boothFpRows, boothSwingLine, cardFp } from './boothCard'
import { placePanel, type PlaceInput } from './boothPanel'

const fp = (o: Partial<BoothFp>): BoothFp => ({ ALP: 0, LIB: 0, NAT: 0, GRN: 0, ONP: 0, IND: 0, OTH: 0, ...o })
const T = (h: number): number => Date.UTC(2026, 10, 28, h)
const row = (at: number, f: Partial<BoothFp>, tcp: [PartyBucket, number] | null, informal = 0): BoothRow => {
  const p = fp(f)
  const formal = Object.values(p).reduce((a, b) => a + b, 0)
  return { at, fp: p, total: formal + informal, tcpA: tcp?.[0] ?? null, tcpPctA: tcp?.[1] ?? null }
}
const place = (name: string, base?: BoothBase, districtId = 1): BoothStatic => ({ id: 10, name, districtId, e: 0, n: 0, ...(base ? { base } : {}) })

// Moomba Park in Broadmeadows, shaped on Simon's example: 1,069 ballots, Labor 61.9 against Liberal on the final two.
const moomba = place('Moomba Park', { match: 'id', a: 'ALP', b: 'LIB', pctA: 68.7 })
const input = (over: Partial<PlaceInput> = {}): PlaceInput => ({
  place: moomba,
  isEvc: false,
  rows: [row(T(10), { ALP: 520, LIB: 260, GRN: 110, ONP: 60, IND: 40, OTH: 30 }, ['ALP', 61.9], 49)],
  at: T(11),
  seat: { id: 1, name: 'Broadmeadows', tcp: { a: 'ALP', b: 'LIB', pctA: 64 }, fp: [{ party: 'ALP', votes: 20000, pct: 50 }] },
  mates: [],
  sameElection: false,
  ticks: [T(10), T(11)],
  ...over,
})
const dot = (over: Partial<BoothDot> = {}): BoothDot => ({
  id: 10, pick: 10, name: 'Moomba Park', districtId: 1, seatName: 'Broadmeadows', e: 0, n: 0, state: 'counted', leader: 'ALP', formal: 1020, share: 51, r0: 3, lit: true, faded: false, outlined: false, ...over,
})

describe('boothCard (VE-330)', () => {
  it('reads name and seat, votes, first preferences, the two-candidate split and the swing', () => {
    const c = boothCard(dot(), placePanel(input()), '2022')
    expect(c.name).toBe('Moomba Park')
    expect(c.seat).toBe('Broadmeadows')
    expect(c.votes).toBe('1,069 votes')
    expect(c.fp.map((f) => f.name)).toEqual(['LAB', 'LIB', 'GRN', 'ON'])
    expect(c.fp[0]).toMatchObject({ party: 'ALP', pct: '51.0%' })
    expect(c.tcp).toMatchObject({ a: 'ALP', b: 'LIB', aName: 'LAB', bName: 'LIB', pctA: 61.9, aText: '61.9%', bText: '38.1%' })
    expect(c.swing).toBe('Swing 6.8 to LIB since 2022')
    expect(c.note).toBeNull()
  })

  it('leaves the swing out on the replay, where the baseline is the same election', () => {
    expect(boothCard(dot(), placePanel(input({ sameElection: true })), '2022').swing).toBeNull()
  })

  it('shows first preferences alone before the final two is counted here', () => {
    const c = boothCard(dot(), placePanel(input({ rows: [row(T(10), { ALP: 50, LIB: 30, GRN: 20 }, null)] })), '2022')
    expect(c.tcp).toBeNull()
    expect(c.fp).toHaveLength(3)
    expect(c.votes).toBe('100 votes')
  })

  it('says no figures yet for a place not counted', () => {
    const c = boothCard(dot({ state: 'waiting', leader: null, formal: 0 }), placePanel(input({ rows: undefined })), '2022')
    expect(c).toMatchObject({ votes: null, fp: [], tcp: null, swing: null, note: 'No figures yet' })
  })

  it('keeps the closed note for a place the VEC closed on the day', () => {
    const closed = place('Keysborough Gardens', undefined, 15919)
    const c = boothCard(dot({ name: 'Keysborough Gardens', closed: true, seatName: 'Mordialloc' }), placePanel(input({ place: closed, rows: undefined })), '2022')
    expect(c.note).toBe('Closed today (flooding). Votes are counted at Chapel (Sirius College).')
    expect(c.fp).toEqual([])
  })

  it('keeps its figures and adds a note for a place closed early', () => {
    const early = place('Wodonga', undefined, 15932)
    const c = boothCard(dot({ name: 'Wodonga', closedEarly: true, seatName: 'Benambra' }), placePanel(input({ place: early })), '2022')
    expect(c.note).toBe('Closed early (poor weather)')
    expect(c.fp.length).toBeGreaterThan(0)
  })

  it('names a joint voting centre and falls back to the dot when there is no single place to read', () => {
    expect(boothCard(dot({ joint: 2 }), placePanel(input()), '2022').note).toBe('Joint voting centre for 2 districts')
    const c = boothCard(dot({ evc: true, seatName: 'Several seats', leader: 'GRN', share: 44, formal: 3200 }), null, '2022')
    expect(c).toMatchObject({ seat: 'Several seats', votes: '3,200 votes', fp: [], tcp: null, note: 'GRN 44% of first preferences' })
  })
})

describe('cardFp', () => {
  const rows = (pcts: [PartyBucket, number][]) => pcts.map(([party, pct]) => ({ party, votes: pct * 10, pct }))
  it('shows the top three, and any more above 5%', () => {
    expect(cardFp(rows([['ALP', 40], ['LIB', 30], ['GRN', 4], ['ONP', 3]])).map((f) => f.party)).toEqual(['ALP', 'LIB', 'GRN'])
    expect(cardFp(rows([['ALP', 40], ['LIB', 25], ['GRN', 15], ['ONP', 12], ['IND', 6], ['OTH', 2]])).map((f) => f.party)).toEqual(['ALP', 'LIB', 'GRN', 'ONP', 'IND'])
  })
})

describe('boothSwingLine', () => {
  const two = { a: 'ALP' as const, b: 'LIB' as const, pctA: 60 }
  it('names the party the swing went to, in code', () => {
    expect(boothSwingLine({ kind: 'moved', party: 'ALP', points: 3.24 }, two, '2022')).toBe('Swing 3.2 to LAB since 2022')
    expect(boothSwingLine({ kind: 'moved', party: 'ALP', points: -6.8 }, two, '2022')).toBe('Swing 6.8 to LIB since 2022')
  })
  it('says nothing for no swing, a different pair, or a swing that rounds to nothing', () => {
    expect(boothSwingLine({ kind: 'none' }, two, '2022')).toBeNull()
    expect(boothSwingLine({ kind: 'different-pair', a: 'ALP', b: 'GRN' }, two, '2022')).toBeNull()
    expect(boothSwingLine({ kind: 'moved', party: 'ALP', points: 0.04 }, two, '2022')).toBeNull()
  })
})

describe('boothFpRows (the panel block)', () => {
  it('lists every party here, largest first, with code, name, share, votes and a bar scaled to the largest', () => {
    const p = placePanel(input())
    const r = boothFpRows(p.fp, { IND: 'Independent: Jo Bloggs' })
    expect(r.map((x) => x.code)).toEqual(['LAB', 'LIB', 'GRN', 'ON', 'IND', 'OTH'])
    expect(r[0]).toMatchObject({ party: 'ALP', name: 'Labor', pct: '51.0%', votes: '520', width: 100 })
    expect(r[1]!.width).toBeCloseTo(50, 5)
    expect(r[4]!.name).toBe('Independent: Jo Bloggs')
    expect(r[5]!.name).toBe('Other party')
  })
})

describe('boothChip (the panel top)', () => {
  it('names who is ahead here on the final two', () => {
    expect(boothChip(placePanel(input()))).toEqual({ party: 'ALP', text: 'LAB ahead here' })
    expect(boothChip(placePanel(input({ rows: [row(T(10), { ALP: 40, LIB: 60 }, ['ALP', 41])] })))).toEqual({ party: 'LIB', text: 'LIB ahead here' })
  })
  it('names the most first preferences before the final two is counted, and nothing before any count', () => {
    expect(boothChip(placePanel(input({ rows: [row(T(10), { GRN: 50, ALP: 30 }, null)] })))).toEqual({ party: 'GRN', text: 'GRN most votes here' })
    expect(boothChip(placePanel(input({ rows: undefined })))).toBeNull()
  })
  it('calls an exact half level', () => {
    expect(boothChip(placePanel(input({ rows: [row(T(10), { ALP: 50, LIB: 50 }, ['ALP', 50])] })))).toEqual({ party: null, text: 'Level here' })
  })
})

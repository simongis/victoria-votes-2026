import { describe, expect, it } from 'vitest'
import type { DistrictStatic } from '@vic26/schema'
import type { Seat } from './seats'
import { leadFact, prefsFact, signedPts, swingFact } from './panelFacts'

const seat = (over: Partial<Seat> = {}): Seat =>
  ({
    id: 1,
    name: 'Oakleigh',
    leader: 'LIB',
    state: 'leading',
    likely: false,
    changing: false,
    close: true,
    pairDoubt: false,
    tcpWithheld: false,
    base: 'ALP',
    baseNote: '2022',
    tcp: { a: 'LIB', b: 'ALP', pctA: 51.15 },
    marginVotes: 812,
    marginCounted: false,
    stillToCount: 13_240,
    pct: 64.9,
    fp: [
      { party: 'LIB', votes: 11916, pct: 34.8 },
      { party: 'ALP', votes: 9032, pct: 26.3 },
      { party: 'GRN', votes: 7023, pct: 20.5 },
      { party: 'ONP', votes: 4357, pct: 12.7 },
    ],
    ...over,
  }) as Seat
const st = (a: string, b: string) => ({ base_tcp_party_a: a, base_tcp_party_b: b, base_tcp_pct_a: 63.45 }) as DistrictStatic

describe('leadFact', () => {
  it('projects the lead, rounded, with the votes still to count', () => {
    expect(leadFact(seat(), { a: 17526, b: 16735 }, 34286)).toEqual({ kind: 'projected', party: 'LIB', votes: 800, left: 13_000 })
  })
  it('says the gap actually counted while preferences cover under half the votes', () => {
    expect(leadFact(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 67.6 } }), { a: 3173, b: 1518 }, 15846)).toEqual({ kind: 'counted', party: 'ALP', votes: 1655, of: 4691 })
  })
  it('uses the counted margin when ingest marks it so', () => {
    expect(leadFact(seat({ marginCounted: true, marginVotes: 572 }), null, null)).toEqual({ kind: 'counted', party: 'LIB', votes: 572, of: null })
  })
  it('none for a declared seat, a seat with no pair, or a pair that may be the wrong two', () => {
    expect(leadFact(seat({ state: 'won' }), null, null)).toBeNull()
    expect(leadFact(seat({ tcp: null }), null, null)).toBeNull()
    // Cranbourne: LIB lead first preferences, the VEC counts LAB v ON.
    const cran = seat({ leader: 'LIB', tcp: { a: 'ALP', b: 'ONP', pctA: 50.77 }, fp: [{ party: 'LIB', votes: 10464, pct: 29.5 }, { party: 'ALP', votes: 9098, pct: 25.6 }, { party: 'ONP', votes: 8403, pct: 23.7 }] })
    expect(leadFact(cran, { a: 18010, b: 17464 }, 35502)).toBeNull()
  })
})

describe('swingFact', () => {
  it('Labor\'s two-candidate swing, signed, when the pair is the 2022 pair', () => {
    expect(swingFact(seat(), st('ALP', 'LIB'))).toEqual({ kind: 'swing', labor: expect.closeTo(-14.6, 1) })
  })
  it('a new contest names both pairs', () => {
    const s = seat({ leader: 'ALP', tcp: { a: 'ALP', b: 'ONP', pctA: 55 }, fp: [{ party: 'ALP', votes: 100, pct: 40 }, { party: 'ONP', votes: 80, pct: 30 }, { party: 'LIB', votes: 20, pct: 10 }] })
    expect(swingFact(s, st('ALP', 'LIB'))).toEqual({ kind: 'new', now: ['ALP', 'ONP'], then: ['ALP', 'LIB'] })
  })
  it('too early to say: nothing', () => {
    expect(swingFact(seat({ pct: 10 }), st('ALP', 'LIB'))).toBeNull()
  })
})

describe('prefsFact', () => {
  it('votes counted after preferences out of the formal count', () => {
    expect(prefsFact(4691, 15846)).toEqual({ counted: 4691, of: 15846, share: 4691 / 15846 })
  })
  it('nothing when preferences cover every vote or there is no count', () => {
    expect(prefsFact(0, 15846)).toBeNull()
    expect(prefsFact(100, 100)).toBeNull()
    expect(prefsFact(10, 0)).toBeNull()
  })
})

describe('signedPts', () => {
  it('one decimal with a real minus sign', () => {
    expect(signedPts(-20.62)).toBe('−20.6')
    expect(signedPts(6.3)).toBe('+6.3')
  })
})

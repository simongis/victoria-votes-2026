import { describe, expect, it } from 'vitest'
import type { DistrictStatic } from '@vic26/schema'
import type { Seat } from './seats'
import { SHORT, seatCard } from './seatCard'

const seat = (over: Partial<Seat> = {}): Seat =>
  ({
    id: 1,
    name: 'Dandenong',
    leader: 'ALP',
    state: 'leading',
    likely: false,
    changing: false,
    close: false,
    pairDoubt: false,
    tcpWithheld: false,
    base: 'ALP',
    tcp: { a: 'ALP', b: 'LIB', pctA: 58.04 },
    pct: 69.52,
    fp: [
      { party: 'ALP', votes: 100, pct: 38.71 },
      { party: 'LIB', votes: 60, pct: 23.04 },
      { party: 'ONP', votes: 50, pct: 19.96 },
      { party: 'GRN', votes: 30, pct: 9.1 },
    ],
    ...over,
  }) as Seat
const st = { base_tcp_party_a: 'ALP', base_tcp_party_b: 'LIB', base_tcp_pct_a: 52.1 } as DistrictStatic
const chip = (over: Partial<Seat>) => seatCard(seat(over), 'leader', st).chip

describe('seatCard', () => {
  it('names the seat and the share counted to one decimal', () => {
    const c = seatCard(seat(), 'leader', st)
    expect(c.name).toBe('Dandenong')
    expect(c.counted).toBe('69.5% counted')
  })
  it('uses Simon\'s party abbreviations (LAB, ON), not the VEC codes', () => {
    expect(SHORT).toEqual({ ALP: 'LAB', LIB: 'LIB', NAT: 'NAT', GRN: 'GRN', ONP: 'ON', IND: 'IND', OTH: 'OTH' })
  })
  it('top three first-preference parties, one decimal', () => {
    expect(seatCard(seat(), 'leader', st).fp).toEqual([
      { party: 'ALP', name: 'LAB', pct: '38.7%', width: 38.71 },
      { party: 'LIB', name: 'LIB', pct: '23.0%', width: 23.04 },
      { party: 'ONP', name: 'ON', pct: '20.0%', width: 19.96 },
    ])
  })
  it('the two-candidate split, leader on the left', () => {
    expect(seatCard(seat(), 'leader', st).tcp).toEqual({ a: 'ALP', b: 'LIB', aName: 'LAB', bName: 'LIB', pctA: 58.04, aText: '58.0%', bText: '42.0%' })
  })
  it('no split bar when the count after preferences is withheld or not in', () => {
    expect(seatCard(seat({ tcp: null }), 'leader', st).tcp).toBeNull()
    expect(seatCard(seat({ tcpWithheld: true }), 'leader', st).tcp).toBeNull()
    expect(seatCard(seat({ tcp: { a: 'ALP', b: null, pctA: 100 } }), 'leader', st).tcp).toBeNull()
  })

  describe('the chip (VE-321, Simon 29 Nov): our colour steps and the 2022 holder, no projection', () => {
    it('an early lead is "ahead"', () => {
      expect(chip({})).toEqual({ party: 'ALP', text: 'LAB ahead' })
      expect(chip({ leader: 'LIB', base: 'ALP' })).toEqual({ party: 'LIB', text: 'LIB ahead' })
    })
    it('firm and the 2022 holder: "retain"; likely is "likely" (VE-352)', () => {
      expect(chip({ state: 'firm' })).toEqual({ party: 'ALP', text: 'LAB retain' })
      expect(chip({ likely: true })).toEqual({ party: 'ALP', text: 'LAB likely' })
    })
    it('firm and not the 2022 holder: "gain"', () => {
      expect(chip({ leader: 'ONP', state: 'firm', changing: true })).toEqual({ party: 'ONP', text: 'ON gain' })
      expect(chip({ leader: 'LIB', likely: true, changing: true })).toEqual({ party: 'LIB', text: 'LIB likely' })
    })
    it('firm with no 2022 holder is a "clear lead"', () => {
      expect(chip({ state: 'firm', base: null })).toEqual({ party: 'ALP', text: 'LAB clear lead' })
      expect(chip({ likely: true, base: null })).toEqual({ party: 'ALP', text: 'LAB likely' })
    })
    it("close, or the VEC pair in doubt: Close, X ahead, in the party's own colour, never In doubt", () => {
      expect(chip({ close: true, likely: true })).toEqual({ party: 'ALP', text: 'Close · LAB ahead' })
      expect(chip({ pairDoubt: true, state: 'firm' })).toEqual({ party: 'ALP', text: 'Close · LAB ahead' })
    })
    it('declared by the VEC: "won", or "gain (won)" from the 2022 holder', () => {
      expect(chip({ state: 'won' })).toEqual({ party: 'ALP', text: 'LAB won' })
      expect(chip({ state: 'won', leader: 'LIB', changing: true })).toEqual({ party: 'LIB', text: 'LIB gain (won)' })
      expect(chip({ state: 'won', base: null })).toEqual({ party: 'ALP', text: 'LAB won' })
      // A declared seat is the VEC's settled result: never "In doubt".
      expect(chip({ state: 'won', close: true })).toEqual({ party: 'ALP', text: 'LAB won' })
    })
  })

  it('nothing in yet', () => {
    const c = seatCard(seat({ leader: null, state: 'none', tcp: null, pct: null, fp: [] }), 'leader', st)
    expect(c).toMatchObject({ counted: null, chip: null, fp: [], tcp: null, empty: 'No figures yet' })
  })
  it('keeps the colour story\'s own figure: Trust adds the swing', () => {
    expect(seatCard(seat({ pct: 62.4, tcp: { a: 'ALP', b: 'LIB', pctA: 54.24 } }), 'trust', st).lens).toBe('Swing 2.1 to Labor')
    expect(seatCard(seat(), 'leader', st).lens).toBeNull()
  })
})

describe('seatCard change line (VE-328)', () => {
  const gainSeat = { leader: 'LIB', base: 'ALP', changing: true, likely: true, state: 'leading' } as Partial<Seat>
  it('only under Changing hands (colour gains)', () => {
    expect(seatCard(seat(gainSeat), 'leader', st).change).toBeNull()
    expect(seatCard(seat(gainSeat), 'trust', st).change).toBeNull()
  })
  it('carries the shared words, leader and holder under gains', () => {
    const c = seatCard(seat({ ...gainSeat, state: 'won' }), 'gains', st).change
    expect(c?.line).toBe('LIB won from LAB')
    expect(c?.leader).toBe('LIB')
    expect(c?.holder).toBe('ALP')
  })
  it('an ahead seat says not settled', () => {
    const c = seatCard(seat({ leader: 'LIB', base: 'ALP', changing: true, likely: false }), 'gains', st).change
    expect(c?.line).toBe('LIB ahead of 2022 holder LAB, not settled')
  })
})

describe('seatCard Labor v Coalition (VE-328)', () => {
  const stLvc = { base_tcp_party_a: 'ALP', base_tcp_party_b: 'LIB', base_tcp_pct_a: 55.3 } as DistrictStatic
  it('null in other views', () => {
    expect(seatCard(seat(), 'leader', st).lvc).toBeNull()
  })
  it('a Labor v Liberal seat: the 2022 line and the swing, from the shared swing helper', () => {
    const c = seatCard(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 52.1 } }), 'lvc', stLvc)
    expect(c.lvc).toEqual({ kind: 'lvc', base: { party: 'ALP', pct: '55.3' }, swing: { text: 'swing 3.2 to LIB', party: 'LIB' } })
    expect(c.lens).toBeNull()
    expect(c.fp).toHaveLength(3)
  })
  it('swing the other way, and no baseline', () => {
    expect(seatCard(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 58.5 } }), 'lvc', stLvc).lvc).toMatchObject({ swing: { text: 'swing 3.2 to LAB', party: 'ALP' } })
    expect(seatCard(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 58.5 } }), 'lvc', undefined).lvc).toEqual({ kind: 'lvc', base: null, swing: null })
  })
  it('another pair names the pair and keeps the first preferences', () => {
    const c = seatCard(seat({ leader: 'LIB', tcp: { a: 'LIB', b: 'IND', pctA: 55 } }), 'lvc', st)
    expect(c.lvc).toEqual({ kind: 'other', a: 'LIB', b: 'IND' })
    expect(c.fp).toHaveLength(3)
  })
})

describe('seatCard early count (VE-354, ADR 0043)', () => {
  it('says Close, names the first-preference leader as ahead on first preferences, and shows no 2CP bar', () => {
    const c = seatCard(seat({ leader: 'ALP', state: 'leading', close: true, earlyCount: true, tcp: null, fp: [{ party: 'ALP', votes: 100, pct: 36 }, { party: 'LIB', votes: 70, pct: 25 }] }), 'leader', st)
    expect(c.chip).toEqual({ party: 'ALP', text: 'Close · LAB ahead' })
    expect(c.fpLead).toBe('LAB ahead on first preferences, early count')
    expect(c.tcp).toBeNull()
  })
})

describe('seatCard wrong-pair seat (VE-348, ADR 0041)', () => {
  // Outside leader: One Nation tops first preferences while the VEC counts Labor v Liberal.
  // ADR 0042 (VE-351): no party leads it; the first-preference leader is kept only for the words.
  const wrong: Partial<Seat> = {
    leader: null,
    wrongPair: true,
    fpLeader: 'ONP',
    state: 'none',
    pairDoubt: true,
    close: true,
    fp: [
      { party: 'ONP', votes: 100, pct: 38 },
      { party: 'ALP', votes: 60, pct: 25 },
      { party: 'LIB', votes: 50, pct: 20 },
    ],
  }
  it("says the leader leads on first preferences and labels the pair as the VEC's early count", () => {
    const c = seatCard(seat(wrong), 'leader', st)
    expect(c.chip).toEqual({ party: null, text: 'In doubt' })
    expect(c.fpLead).toBe('ON leads on first preferences')
    expect(c.tcpLabel).toBe("VEC's early count")
    expect(c.tcp).not.toBeNull()
  })
  it('is not an empty "no figures yet" card although it has no leader', () => {
    const c = seatCard(seat(wrong), 'leader', st)
    expect(c.empty).toBeNull()
    expect(c.fp.length).toBeGreaterThan(0)
  })
  it('leaves a normal seat alone', () => {
    const c = seatCard(seat(), 'leader', st)
    expect(c.fpLead).toBeNull()
    expect(c.tcpLabel).toBeNull()
  })
  it("a withheld count has no bar to label, and a declared seat is the VEC's settled result", () => {
    // ADR 0042 decision 4: a withheld in-doubt seat still names who leads on first preferences, with no bar to label.
    expect(seatCard(seat({ ...wrong, tcpWithheld: true, tcp: null }), 'leader', st)).toMatchObject({ fpLead: 'ON leads on first preferences', tcpLabel: null, tcp: null, chip: { party: null, text: 'In doubt' } })
    expect(seatCard(seat({ ...wrong, state: 'won' }), 'leader', st)).toMatchObject({ fpLead: null, tcpLabel: null })
  })
  it('a pair in doubt where the outsider is only second keeps the old card', () => {
    const c = seatCard(seat({ pairDoubt: true, leader: 'ALP', fp: [{ party: 'ALP', votes: 100, pct: 40 }, { party: 'ONP', votes: 70, pct: 28 }, { party: 'LIB', votes: 40, pct: 17 }] }), 'leader', st)
    expect(c.fpLead).toBeNull()
    expect(c.tcpLabel).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import type { CandidateAttributes, DistrictHistoryRow, DistrictStatic } from '@vic26/schema'
import { EARLY_2CP_SHARE, earlyCountLine, tcpCoverage, tcpTotalsOf, withTcpTotals } from './earlyCount'
import { changeState } from './changeWords'
import { gainShown, listRow } from './list'
import { seatStatus, statusText } from './seatStatus'
import { seatFromHistory, seatsFromRows, statsOf, tallyOf } from './seats'

// ADR 0043. Dandenong on 2 Dec: LIB 53.2 on 3,361 of 35,331 formal votes, 0 of 27 booths; Labor leads first preferences 35.6 to 25.5.
const st = (over: Partial<DistrictStatic> = {}): DistrictStatic =>
  ({ district_id: 1, district_name: 'Dandenong District', enrolment: 50_000, base_winner_party: 'ALP', base_source: 'SE2022', ...over }) as DistrictStatic

const dandenong = (over: Partial<DistrictHistoryRow> = {}): DistrictHistoryRow =>
  ({
    snapshot_id: '20261202_090000',
    snapshot_at: 0,
    district_id: 1,
    pct_counted: 31,
    pct_booths: 0,
    fp_ALP: 12_578,
    fp_LIB: 9_010,
    fp_NAT: 0,
    fp_GRN: 5_000,
    fp_ONP: 3_000,
    fp_IND: 3_000,
    fp_OTH: 2_743,
    fp_total: 37_000,
    lead_party: 'ALP',
    tcp_party_a: 'LIB',
    tcp_party_b: 'ALP',
    tcp_pct_a: 53.2,
    tcp_withheld: false,
    changed_hands: true,
    status: 'counting',
    elected_party: null,
    tcp_total: 3_361,
    ...over,
  }) as DistrictHistoryRow

describe('tcpCoverage', () => {
  it('is the two-candidate votes over formal first-preference votes', () => {
    expect(tcpCoverage(3_361, 35_331)).toBeCloseTo(0.0951, 3)
  })
  it('is unknown (null) when either figure is missing or there are no formal votes', () => {
    expect(tcpCoverage(null, 35_331)).toBeNull()
    expect(tcpCoverage(3_361, 0)).toBeNull()
  })
  it('the threshold is 25%', () => expect(EARLY_2CP_SHARE).toBe(0.25))
})

describe('tcpTotalsOf and withTcpTotals', () => {
  const cand = (district_id: number, tcp_votes: number | null): CandidateAttributes => ({ district_id, tcp_votes }) as CandidateAttributes
  it('sums the pair per district, and leaves a district with no candidates unknown', () => {
    const m = tcpTotalsOf([cand(1, 2_000), cand(1, 1_361), cand(1, null), cand(2, 0), cand(2, null)])
    expect(m.get(1)).toBe(3_361)
    // All-null (a lagging publish) or zero is unknown, not "no pair votes", so the existing rules apply.
    expect(m.has(2)).toBe(false)
    expect(m.has(3)).toBe(false)
    expect(tcpTotalsOf([cand(4, null), cand(4, null)]).has(4)).toBe(false)
  })
  it('stamps a row only where the district is known, keeping any tcp_total the row already has', () => {
    const rows = [dandenong({ tcp_total: null }), dandenong({ district_id: 2, tcp_total: null }), dandenong({ district_id: 3, tcp_total: 99 })]
    const out = withTcpTotals(rows, new Map([[1, 3_361], [3, 5]]))
    expect(out.map((r) => r.tcp_total)).toEqual([3_361, null, 99])
  })
})

describe('an early 2CP count (ADR 0043)', () => {
  it('Dandenong: reads Close, led by the first-preference leader, not changing hands, no swing, no margin', () => {
    const s = seatFromHistory(dandenong(), st())
    expect(s.earlyCount).toBe(true)
    expect(s.leader).toBe('ALP')
    expect(s.state).toBe('leading')
    expect(s.likely).toBe(false)
    expect(s.close).toBe(true)
    expect(s.inDoubt).toBe(true)
    expect(s.changing).toBe(false)
    expect(s.tcp).toBeNull()
    expect(s.marginVotes).toBeNull()
    expect(gainShown(s)).toBe(false)
    expect(changeState(s)).toBe('holding')
    expect(statusText(seatStatus(s), (p) => p)).toBe('Close · ALP ahead')
    expect(listRow(s, st()).status).toBe('Close')
  })

  it('counts Dandenong as Labor in the tally, in no changing-hands count, and as one close seat', () => {
    const seats = seatsFromRows([dandenong()], [st()])
    expect(tallyOf(seats).leading.ALP).toBe(1)
    expect(tallyOf(seats).firm.ALP).toBe(0)
    expect(statsOf(seats)).toMatchObject({ close: 1, changing: 0, inDoubt: 1 })
  })

  it('a first-preference leader who is not the holder is ahead, not settled, never a gain', () => {
    const s = seatFromHistory(dandenong({ lead_party: 'LIB', tcp_party_a: 'ALP', tcp_party_b: 'LIB', tcp_pct_a: 46.8 }), st())
    expect(s.earlyCount).toBe(true)
    expect(s.leader).toBe('LIB')
    expect(s.changing).toBe(false)
    expect(gainShown(s)).toBe(false)
    expect(changeState(s)).toBe('ahead')
  })

  it('Mulgrave at 9.2% coverage is early', () => {
    const s = seatFromHistory(dandenong({ fp_ALP: 10_000, fp_LIB: 8_000, fp_GRN: 4_000, fp_ONP: 3_000, fp_IND: 3_000, fp_OTH: 2_000, tcp_total: 2_760 }), st())
    expect(s.earlyCount).toBe(true)
  })

  it('exactly 25.0% is not early: existing rules apply', () => {
    const base = { fp_ALP: 16_000, fp_LIB: 10_000, fp_GRN: 5_000, fp_ONP: 3_000, fp_IND: 3_000, fp_OTH: 3_000 } // 40,000 formal
    const at = seatFromHistory(dandenong({ ...base, tcp_total: 10_000 }), st())
    expect(at.earlyCount).toBeFalsy()
    expect(at.tcp).toEqual({ a: 'LIB', b: 'ALP', pctA: 53.2 })
    const under = seatFromHistory(dandenong({ ...base, tcp_total: 9_999 }), st())
    expect(under.earlyCount).toBe(true)
  })

  it('unknown coverage (no tcp_total) keeps the existing behaviour', () => {
    const s = seatFromHistory(dandenong({ tcp_total: null }), st())
    expect(s.earlyCount).toBeFalsy()
    expect(s.tcp).not.toBeNull()
    expect(s.leader).toBe('LIB')
  })

  it('a declared seat is the VEC settled result whatever the coverage', () => {
    const s = seatFromHistory(dandenong({ status: 'declared', elected_party: 'ALP' }), st())
    expect(s.earlyCount).toBeFalsy()
    expect(s.state).toBe('won')
  })

  it('a wrong-pair seat stays wrong-pair (ADR 0041 and 0042 come first)', () => {
    const s = seatFromHistory(dandenong({ lead_party: 'ONP', fp_ONP: 15_000, tcp_total: 1_000 }), st())
    expect(s.wrongPair).toBe(true)
    expect(s.leader).toBeNull()
    expect(s.earlyCount).toBeFalsy()
  })

  it('a withheld count stays withheld', () => {
    const s = seatFromHistory(dandenong({ tcp_withheld: true, tcp_pct_a: null, tcp_party_a: null, tcp_party_b: null, tcp_total: 0 }), st())
    expect(s.earlyCount).toBeFalsy()
    expect(s.tcpWithheld).toBe(true)
  })

  it('a seat with no 2CP yet is not an early count (nothing to hold back)', () => {
    const s = seatFromHistory(dandenong({ tcp_party_a: null, tcp_party_b: null, tcp_pct_a: null, tcp_total: null }), st())
    expect(s.earlyCount).toBeFalsy()
  })

  it('words', () => {
    expect(earlyCountLine('Labor')).toBe('Labor ahead on first preferences, early count')
  })
})

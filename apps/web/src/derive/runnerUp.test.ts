import { describe, expect, it } from 'vitest'
import type { DistrictHistoryRow, DistrictStatic } from '@vic26/schema'
import { runnerUpLine, runnerUpOutsidePair } from './runnerUp'
import { earlyCountLine } from './earlyCount'
import { seatCard } from './seatCard'
import { seatStatus, statusText } from './seatStatus'
import { seatFromHistory, seatsFromRows, statsOf, tallyOf, type FpShare } from './seats'

// ADR 0044, snapshot 20261202_123016. A VEC pair that leaves out the first-preference runner-up while nobody has half the vote.
const st = (over: Partial<DistrictStatic> = {}): DistrictStatic =>
  ({ district_id: 1, district_name: 'Ripon District', enrolment: 50_000, base_winner_party: 'ALP', base_source: 'SE2022', ...over }) as DistrictStatic

type Fp = Partial<Record<'ALP' | 'LIB' | 'NAT' | 'GRN' | 'ONP' | 'IND' | 'OTH', number>>
/** Formal votes come to 40,000 in each fixture, so the percentages read straight off the votes. */
const row = (fp: Fp, over: Partial<DistrictHistoryRow> = {}): DistrictHistoryRow =>
  ({
    snapshot_id: '20261202_123016',
    snapshot_at: 0,
    district_id: 1,
    pct_counted: 60,
    pct_booths: 60,
    fp_ALP: 0,
    fp_LIB: 0,
    fp_NAT: 0,
    fp_GRN: 0,
    fp_ONP: 0,
    fp_IND: 0,
    fp_OTH: 0,
    ...Object.fromEntries(Object.entries(fp).map(([k, v]) => [`fp_${k}`, v])),
    fp_total: 42_000,
    lead_party: 'ONP',
    tcp_party_a: 'ONP',
    tcp_party_b: 'ALP',
    tcp_pct_a: 64,
    tcp_withheld: false,
    changed_hands: true,
    status: 'counting',
    elected_party: null,
    tcp_total: 40_000,
    ...over,
  }) as DistrictHistoryRow

// Ripon: ONP 32.3, LIB 24.5, ALP 18.1, the rest 25.1
const ripon = (over: Partial<DistrictHistoryRow> = {}) => row({ ONP: 12_920, LIB: 9_800, ALP: 7_240, GRN: 5_000, IND: 3_040, OTH: 2_000 }, over)
const fpOf = (r: DistrictHistoryRow): FpShare[] => seatFromHistory(r, st()).fp
const RIPON_PAIR = { a: 'ONP', b: 'ALP', party: 'LIB' } as const

describe('runnerUpOutsidePair (ADR 0044 decision 1)', () => {
  it('Ripon: LIB is second on first preferences, the VEC counts ONP v ALP, ONP is under 50%', () => {
    expect(runnerUpOutsidePair(fpOf(ripon()), { a: 'ONP', b: 'ALP' })).toBe('LIB')
  })
  it('Berwick: LIB 48.5, ONP 18.8, pair LIB v ALP, so ONP is left out', () => {
    const r = row({ LIB: 19_400, ONP: 7_520, ALP: 6_000, GRN: 4_000, IND: 2_000, OTH: 1_080 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ALP', tcp_pct_a: 58 })
    expect(runnerUpOutsidePair(fpOf(r), { a: 'LIB', b: 'ALP' })).toBe('ONP')
  })
  it('Preston: ALP 23.6, LIB 20.1, GRN 19.7, pair GRN v ALP, so LIB is left out', () => {
    const r = row({ ALP: 9_440, LIB: 8_040, GRN: 7_880, ONP: 6_000, IND: 4_000, OTH: 4_640 }, { lead_party: 'ALP', tcp_party_a: 'GRN', tcp_party_b: 'ALP', tcp_pct_a: 51 })
    expect(runnerUpOutsidePair(fpOf(r), { a: 'GRN', b: 'ALP' })).toBe('LIB')
  })
  it('Mornington: a leader on 52.7% has a majority, so nothing is flagged', () => {
    const r = row({ LIB: 21_080, ALP: 8_000, ONP: 6_000, GRN: 4_920 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ONP', tcp_pct_a: 70 })
    expect(runnerUpOutsidePair(fpOf(r), { a: 'LIB', b: 'ONP' })).toBeNull()
  })
  it('a pair that is the first-preference top two is not flagged', () => {
    expect(runnerUpOutsidePair(fpOf(ripon()), { a: 'ONP', b: 'LIB' })).toBeNull()
  })
  it('exactly 50.0% is a majority, so not flagged; a hair under is', () => {
    const at = row({ LIB: 20_000, ONP: 8_000, ALP: 7_000, GRN: 5_000 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ALP' })
    expect(runnerUpOutsidePair(fpOf(at), { a: 'LIB', b: 'ALP' })).toBeNull()
    const under = row({ LIB: 19_999, ONP: 8_000, ALP: 7_000, GRN: 5_000 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ALP' })
    expect(runnerUpOutsidePair(fpOf(under), { a: 'LIB', b: 'ALP' })).toBe('ONP')
  })
  it('no pair, a one-sided pair or no first preferences: nothing to say', () => {
    expect(runnerUpOutsidePair(fpOf(ripon()), null)).toBeNull()
    expect(runnerUpOutsidePair(fpOf(ripon()), { a: 'ONP', b: null })).toBeNull()
    expect(runnerUpOutsidePair([], { a: 'ONP', b: 'ALP' })).toBeNull()
  })
  it('a leader outside the pair is the wrong-pair case (ADR 0041, 0042), not this one', () => {
    expect(runnerUpOutsidePair(fpOf(ripon()), { a: 'LIB', b: 'ALP' })).toBeNull()
  })
  it('the Independent and Other buckets sum many candidates, so they are never named as the runner-up', () => {
    const ind = row({ ONP: 12_000, IND: 11_000, ALP: 9_000, LIB: 8_000 }, { lead_party: 'ONP', tcp_party_a: 'ONP', tcp_party_b: 'ALP' })
    expect(runnerUpOutsidePair(fpOf(ind), { a: 'ONP', b: 'ALP' })).toBeNull()
  })
})

describe('the seat (ADR 0044 decisions 2 and 3)', () => {
  it('Ripon is flagged and keeps its status, colour, tally and changing hands as before', () => {
    const s = seatFromHistory(ripon(), st())
    expect(s.noRunnerUp).toEqual(RIPON_PAIR)
    expect(s.leader).toBe('ONP')
    expect(s.changing).toBe(true)
    expect(s.tcp).toEqual({ a: 'ONP', b: 'ALP', pctA: 64 })
    // The existing rules decide the words (ADR 0041 to 0043 first); the label never changes them.
    expect(statusText(seatStatus(s), (p) => p)).toBe('Close · ONP ahead')
  })
  it('does not move the tally or the stats', () => {
    const seats = seatsFromRows([ripon(), ripon({ district_id: 2 })], [st(), st({ district_id: 2 })])
    expect([...seats.values()].every((s) => s.noRunnerUp)).toBe(true)
    const t = tallyOf(seats)
    expect(t.leading.ONP + t.firm.ONP).toBe(2)
    expect(statsOf(seats).changing).toBe(2)
  })
  it('Mornington and a top-two pair are not flagged', () => {
    expect(seatFromHistory(row({ LIB: 21_080, ALP: 8_000, ONP: 6_000, GRN: 4_920 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ONP' }), st()).noRunnerUp).toBeUndefined()
    expect(seatFromHistory(ripon({ tcp_party_b: 'LIB' }), st()).noRunnerUp).toBeUndefined()
  })
  it('a declared seat and a withheld count are not flagged', () => {
    expect(seatFromHistory(ripon({ status: 'declared', elected_party: 'ONP' }), st()).noRunnerUp).toBeUndefined()
    expect(seatFromHistory(ripon({ tcp_withheld: true, tcp_party_a: null, tcp_party_b: null, tcp_pct_a: null }), st()).noRunnerUp).toBeUndefined()
  })
  it('an ADR 0042 seat (leader outside the pair, Eureka) keeps its In doubt wording and is not flagged', () => {
    const s = seatFromHistory(ripon({ tcp_party_a: 'LIB', tcp_party_b: 'ALP', tcp_pct_a: 61 }), st())
    expect(s.wrongPair).toBe(true)
    expect(s.noRunnerUp).toBeUndefined()
    expect(statusText(seatStatus(s), (p) => p)).toBe('In doubt')
  })
  it('an early count (ADR 0043) that also leaves out the runner-up keeps the early words and is flagged too', () => {
    const s = seatFromHistory(ripon({ tcp_total: 3_000 }), st())
    expect(s.earlyCount).toBe(true)
    expect(s.noRunnerUp).toEqual(RIPON_PAIR)
    const card = seatCard(s, 'leader', st())
    expect(card.fpLead).toBe(earlyCountLine('ON'))
    expect(card.noRunnerUp).toBe(runnerUpLine(RIPON_PAIR))
  })
})

describe('words', () => {
  it('the one line, with the app party names', () => {
    expect(runnerUpLine(RIPON_PAIR)).toBe('The VEC is counting One Nation v Labor. Liberal came second on first preferences and is not in this count.')
  })
  it('the card carries the line and no swing for a flagged seat; an ordinary seat carries neither', () => {
    const flagged = seatFromHistory(ripon(), st())
    const base = { base_tcp_party_a: 'ALP', base_tcp_party_b: 'LIB', base_tcp_pct_a: 55 } as Partial<DistrictStatic>
    expect(seatCard(flagged, 'trust', st(base)).noRunnerUp).toBe(runnerUpLine(RIPON_PAIR))
    expect(seatCard(flagged, 'trust', st(base)).lens).toBeNull()
    // Berwick (LIB v ALP) reads as Labor v Coalition on that lens; its swing is left off too.
    const berwick = seatFromHistory(row({ LIB: 19_400, ONP: 7_520, ALP: 6_000, GRN: 4_000, IND: 2_000, OTH: 1_080 }, { lead_party: 'LIB', tcp_party_a: 'LIB', tcp_party_b: 'ALP', tcp_pct_a: 58 }), st({ ...base, base_winner_party: 'ALP' }))
    expect(berwick.noRunnerUp).toBeDefined()
    expect(seatCard(berwick, 'lvc', st(base)).lvc).toMatchObject({ kind: 'lvc', swing: null })
    expect(seatCard(seatFromHistory(ripon({ tcp_party_b: 'LIB' }), st()), 'trust', st()).noRunnerUp).toBeNull()
  })
})

describe('the info sheet explainer (ADR 0044 decision 4)', () => {
  it('is under 60 words in all, plain, with no em dash', async () => {
    const { NEWS_MAPS_HEADING, NEWS_MAPS_NOTE } = await import('../footer')
    const text = `${NEWS_MAPS_HEADING} ${NEWS_MAPS_NOTE}`
    expect(text.split(/\s+/).length).toBeLessThan(60)
    expect(text).not.toContain('—')
    expect(NEWS_MAPS_HEADING).toBe('Why does this map differ from news maps?')
  })
})

describe('ties for second place', () => {
  it('two parties level on votes for second: no single runner-up, so no label', () => {
    const r = row({ ONP: 14_000, LIB: 7_000, GRN: 7_000, ALP: 5_000, IND: 3_000, OTH: 4_000 }, { lead_party: 'ONP', tcp_party_a: 'ONP', tcp_party_b: 'ALP' })
    expect(runnerUpOutsidePair(fpOf(r), { a: 'ONP', b: 'ALP' })).toBeNull()
    expect(seatFromHistory(r, st()).noRunnerUp).toBeUndefined()
    // One vote apart is not a tie.
    const r2 = row({ ONP: 14_000, LIB: 7_001, GRN: 7_000, ALP: 5_000, IND: 3_000, OTH: 3_999 }, { lead_party: 'ONP', tcp_party_a: 'ONP', tcp_party_b: 'ALP' })
    expect(runnerUpOutsidePair(fpOf(r2), { a: 'ONP', b: 'ALP' })).toBe('LIB')
  })
})

describe('the info sheet note keeps the earlier explanations', () => {
  it('says a seat is won only when the VEC declares it, and what an early count reads as', async () => {
    const { NEWS_MAPS_NOTE } = await import('../footer')
    expect(NEWS_MAPS_NOTE).toContain('won only when the VEC declares it')
    expect(NEWS_MAPS_NOTE).toContain('under a quarter')
    expect(NEWS_MAPS_NOTE).toContain('reads Close')
    expect(NEWS_MAPS_NOTE).toContain('may not be the top two')
  })
})

import { describe, expect, it } from 'vitest'
import type { Seat } from './seats'
import { gainShown } from './list'
import { PARTY_CODES, changeCounts, changeState, changeWords } from './changeWords'

const seat = (over: Partial<Seat> = {}): Seat => ({ leader: 'ALP', base: 'ALP', changing: false, state: 'firm', likely: false, pairDoubt: false, tcp: { a: 'ALP', b: 'LIB', pctA: 60 }, pct: 60, ...over }) as Seat

describe('Changing hands state (VE-326)', () => {
  it('is changed once a new leader is firm or declared (VE-352: the seats that say gain)', () => {
    expect(changeState(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'firm' }))).toBe('changed')
    expect(changeState(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'won' }))).toBe('changed')
    // Simon, 1 Dec: a Likely lead counts too, so the key, the lines and the rail chip all use gainShown.
    expect(changeState(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'leading', likely: true }))).toBe('changed')
  })
  it('equals gainShown for every combination of state, likely and pair doubt', () => {
    for (const state of ['none', 'leading', 'firm', 'won'] as const) for (const likely of [false, true]) for (const pairDoubt of [false, true]) {
      const s = seat({ leader: 'LIB', base: 'ALP', changing: true, state, likely, pairDoubt, pct: 40 })
      expect(changeState(s) === 'changed').toBe(gainShown(s))
    }
  })
  it('is ahead while another party leads but the lead is not yet Likely, or the pair may be the wrong two', () => {
    expect(changeState(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'leading', pct: 27 }))).toBe('ahead')
    expect(changeState(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'firm', pairDoubt: true }))).toBe('ahead')
  })
  it('is holding when the 2022 holder leads, and none with no figures', () => {
    expect(changeState(seat())).toBe('holding')
    expect(changeState(seat({ state: 'leading', pct: 5 }))).toBe('holding')
    expect(changeState(seat({ leader: null, state: 'none', tcp: null, pct: null }))).toBe('none')
    expect(changeState(undefined)).toBe('none')
  })
})

describe('changeWords (VE-326)', () => {
  it('names the parties by short code', () => {
    expect(PARTY_CODES).toEqual({ ALP: 'LAB', LIB: 'LIB', NAT: 'NAT', GRN: 'GRN', ONP: 'ON', IND: 'IND', OTH: 'OTH' })
  })
  it('says a changed seat is a gain from the 2022 holder', () => {
    expect(changeWords(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'firm' }))).toEqual({ state: 'changed', line: 'LIB gain from LAB', leader: 'LIB', holder: 'ALP' })
  })
  it('says a likely, firm or won seat in its own words', () => {
    const base = { leader: 'LIB', base: 'ALP', changing: true } as const
    expect(changeWords(seat({ ...base, state: 'leading', likely: true })).line).toBe('LIB likely gain from LAB')
    expect(changeWords(seat({ ...base, state: 'firm' })).line).toBe('LIB gain from LAB')
    expect(changeWords(seat({ ...base, state: 'won' })).line).toBe('LIB won from LAB')
  })
  it('says another party is ahead of the 2022 holder, not settled', () => {
    expect(changeWords(seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'leading', pct: 27 }))).toEqual({ state: 'ahead', line: 'LIB ahead of 2022 holder LAB, not settled', leader: 'LIB', holder: 'ALP' })
  })
  it('says the holder is holding, and no figures yet', () => {
    expect(changeWords(seat({ leader: 'NAT', base: 'NAT' }))).toEqual({ state: 'holding', line: 'NAT holding (2022)', leader: 'NAT', holder: 'NAT' })
    expect(changeWords(seat({ leader: null, base: 'ONP', state: 'none' }))).toEqual({ state: 'none', line: 'No figures yet', leader: null, holder: 'ONP' })
  })
})

describe('changeCounts (VE-326)', () => {
  it('counts each state once per seat, for the key', () => {
    const seats = [
      seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'firm' }),
      seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'leading', likely: true }),
      seat({ leader: 'LIB', base: 'ALP', changing: true, state: 'leading' }),
      seat({ leader: 'GRN', base: 'ALP', changing: true, state: 'leading' }),
      seat(),
      seat({ leader: null, state: 'none' }),
    ]
    expect(changeCounts(seats)).toEqual({ changed: 2, ahead: 2, holding: 1, none: 1 })
  })
})

describe('wrong-pair seat (ADR 0042, VE-351)', () => {
  const wrong = seat({ leader: null, state: 'none', wrongPair: true, fpLeader: 'ONP', base: 'ALP', changing: false, pairDoubt: true })
  it('is not changed, ahead or holding, and is counted in none', () => {
    expect(changeState(wrong)).toBe('none')
    expect(changeCounts([wrong])).toEqual({ changed: 0, ahead: 0, holding: 0, none: 1 })
    expect(changeWords(wrong).line).toBe('In doubt, no party ahead')
  })
})

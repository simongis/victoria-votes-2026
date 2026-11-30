import { describe, expect, it } from 'vitest'
import type { DistrictStatic } from '@vic26/schema'
import type { Seat } from './seats'
import { SHOW_DELAY_MS, hexLabel, labelDelay } from './hexLabel'

const seat = (over: Partial<Seat> = {}): Seat =>
  ({ id: 1, name: 'Richmond', leader: 'ALP', state: 'leading', tcp: { a: 'ALP', b: 'LIB', pctA: 54.24 }, pct: 62.4, ...over }) as Seat
const st = { base_tcp_party_a: 'ALP', base_tcp_party_b: 'LIB', base_tcp_pct_a: 52.1 } as DistrictStatic

describe('hexLabel', () => {
  it('Leader: name, who is leading, and the two-candidate share', () => {
    expect(hexLabel(seat(), 'leader', st)).toEqual({ name: 'Richmond', leader: 'ALP', lead: 'Labor leading', extra: 'Labor 54.2%, 62% counted' })
  })
  it('says won for a declared seat', () => {
    expect(hexLabel(seat({ state: 'won', tcp: { a: 'LIB', b: 'ALP', pctA: 51 }, leader: 'LIB' }), 'leader', undefined).lead).toBe('Liberal won')
  })
  it('says no figures yet when nothing is in', () => {
    expect(hexLabel(seat({ leader: null, state: 'none', tcp: null, pct: null }), 'leader', st)).toEqual({ name: 'Richmond', leader: null, lead: 'No figures yet', extra: null })
  })
  it('has only the counted figure when the two-candidate count is not in', () => {
    expect(hexLabel(seat({ tcp: null }), 'leader', st).extra).toBe('62% counted')
  })
  it('Trust: adds the swing in words once enough is counted', () => {
    expect(hexLabel(seat(), 'trust', st).extra).toBe('Labor 54.2%, swing 2.1 to Labor, 62% counted')
  })
  it('Trust: no swing while too little is counted', () => {
    expect(hexLabel(seat({ pct: 20 }), 'trust', st).extra).toBe('Labor 54.2%, 20% counted')
  })
it('a declared seat has no counted figure on the hex, so the label leaves it out too (FB-182)', () => {    expect(hexLabel(seat({ state: 'won' }), 'leader', st).extra).toBe('Labor 54.2%')  })
  it('How sure: the counted share', () => {
    expect(hexLabel(seat(), 'certainty', st).extra).toBe('62% counted')
    expect(hexLabel(seat({ pct: null }), 'certainty', st).extra).toBe('Nothing counted yet')
  })
})

describe('labelDelay (VE-120, VE-321)', () => {
  it('waits 450 ms on a pointer hover, so the map shows first (Simon, 29 Nov)', () => {
    expect(SHOW_DELAY_MS).toBe(450)
    expect(labelDelay({ keyboard: false })).toBe(450)
  })
  it('shows at once on keyboard focus', () => {
    expect(labelDelay({ keyboard: true })).toBe(0)
  })
  it('has no instant follow: the next seat waits the full delay too', () => {
    // The old grace rule (VE-120) showed a neighbour's label at once; each seat now waits its own 450 ms.
    expect(labelDelay({ keyboard: false })).toBe(SHOW_DELAY_MS)
  })
})

describe('hexLabel, pair in doubt (VE-293)', () => {
  const doubt = seat({ fp: [{ party: 'ALP', votes: 1, pct: 40 }, { party: 'GRN', votes: 1, pct: 28 }, { party: 'LIB', votes: 1, pct: 17 }], pct: 60 })
  it("does not call the VEC's pair the seat's result", () => {
    expect(hexLabel(doubt, 'leader', st).lead).toBe("Labor leading on the VEC's count (final two in doubt)")
  })
  it('leaves a declared seat alone', () => {
    expect(hexLabel({ ...doubt, state: 'won' }, 'leader', st).lead).toBe('Labor won')
  })
})

describe('hexLabel wrong-pair seat (ADR 0042, VE-351)', () => {
  it('says in doubt and what the VEC is counting, not no figures', () => {
    const wrong = seat({ leader: null, state: 'none', wrongPair: true, fpLeader: 'ONP', tcp: { a: 'LIB', b: 'ALP', pctA: 60 } })
    expect(hexLabel(wrong, 'leader', st)).toEqual({ name: 'Richmond', leader: null, lead: 'In doubt: the VEC is counting a different pair', extra: 'VEC counting Liberal v Labor' })
  })
})

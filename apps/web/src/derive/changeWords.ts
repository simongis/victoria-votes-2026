/**
 * Changing hands (VE-326, Simon 29 Nov): the view shows only what differs from 2022, in three states. The map paint
 * (seatPaint 'gains'), the key's counts and the words on the hover card and the panel all read `changeState`, so they
 * cannot disagree.
 * - changed: a new leader that is likely, firm or declared (gainShown, the same as the rail chip and the gains cards).
 * - ahead: another party leads but is not yet likely (an early lead, or the counted pair may be the wrong two), so it is not settled.
 * - holding: the 2022 holder leads.
 * - none: no figures yet.
 */
import type { PartyBucket } from '@vic26/schema'
import { gainShown } from './list'
import type { Seat } from './seats'

export type ChangeState = 'changed' | 'ahead' | 'holding' | 'none'

/** Short party codes for the change words: "LIB gain from LAB". Labor is LAB, as in the press, not the schema's ALP. */
export const PARTY_CODES: Record<PartyBucket, string> = { ALP: 'LAB', LIB: 'LIB', NAT: 'NAT', GRN: 'GRN', ONP: 'ON', IND: 'IND', OTH: 'OTH' }

export interface ChangeWords {
  state: ChangeState
  /** One short line: "LIB gain from LAB", "LIB likely gain from LAB", "LIB won from LAB", "LIB ahead of 2022 holder LAB, not settled", "LAB holding (2022)" or "No figures yet". */
  line: string
  /** The party ahead now, for colouring; null with no figures. */
  leader: PartyBucket | null
  /** The 2022 holder (the by-election or supplementary winner for Prahran and Narracan). */
  holder: PartyBucket | null
}

export function changeState(s: Seat | undefined): ChangeState {
  if (!s?.leader) return 'none'
  // Simon, 1 Dec: likely, firm and won non-holder seats all count, exactly gainShown (ADR 0033), so the key, the rail chip and the gains cards agree.
  if (gainShown(s)) return 'changed'
  // ADR 0043: an early 2CP count never changes hands, but a first-preference leader who is not the holder is still "ahead, not settled".
  if (s.earlyCount && s.base !== null && s.leader !== s.base) return 'ahead'
  return s.changing ? 'ahead' : 'holding'
}

export function changeWords(s: Seat): ChangeWords {
  const state = changeState(s)
  const leader = s.leader ?? null
  const holder = s.base ?? null
  const to = leader ? PARTY_CODES[leader] : ''
  const from = holder ? PARTY_CODES[holder] : '?'
  const gain = s.state === 'won' ? `${to} won from ${from}` : s.state === 'firm' ? `${to} gain from ${from}` : `${to} likely gain from ${from}`
  const open = `${to} ahead of 2022 holder ${from}, not settled`
  const line = state === 'changed' ? gain : state === 'ahead' ? open : state === 'holding' ? `${to} holding (2022)` : s.wrongPair ? 'In doubt, no party ahead' : 'No figures yet'
  return { state, line, leader, holder }
}

/** The three states the map key and the "i" name (key K1), in this order and these words. */
export const CHANGE_KEY: readonly { state: Exclude<ChangeState, 'none'>; label: string }[] = [
  { state: 'changed', label: 'Changing hands' },
  { state: 'ahead', label: 'Another party ahead, not settled' },
  { state: 'holding', label: 'Holding' },
]

export type ChangeCounts = Record<ChangeState, number>

/** Seats in each state, for the key's live counts. */
export function changeCounts(seats: Iterable<Seat>): ChangeCounts {
  const n: ChangeCounts = { changed: 0, ahead: 0, holding: 0, none: 0 }
  for (const s of seats) n[changeState(s)] += 1
  return n
}

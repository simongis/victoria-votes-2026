import type { DistrictStatic, PartyBucket } from '@vic26/schema'
import { PARTY_NAMES } from '../parties'
import type { Colour } from '../state/view'
import { lvcRead, swingShown } from './colour'
import { isPairDoubt } from './pairNote'
import type { Seat } from './seats'
import { seatStatus, statusText } from './seatStatus'

export interface HexLabelText {
  name: string
  /** The leader's party, for the colour dot; null when no one leads yet. */
  leader: PartyBucket | null
  lead: string
  extra: string | null
}

/**
 * The words on a hexagon's hover label (VE-107). Kept short: the screen reader text is `seatLabel`, this is the quick
 * visual one, and what it adds depends on the colour story on show.
 */
export function hexLabel(s: Seat, colour: Colour, st: DistrictStatic | undefined): HexLabelText {
  // ADR 0042 (VE-351): no party leads a wrong-pair seat. Say so, and what the VEC is counting.
  if (!s.leader && s.wrongPair) {
    const t = s.tcp
    return { name: s.name, leader: null, lead: 'In doubt: the VEC is counting a different pair', extra: t?.b ? `VEC counting ${PARTY_NAMES[t.a]} v ${PARTY_NAMES[t.b]}` : null }
  }
  if (!s.leader) return { name: s.name, leader: null, lead: 'No figures yet', extra: colour === 'certainty' ? 'Nothing counted yet' : null }
  // VE-293: a lead between a pair that may be the wrong two is the VEC's count, not the seat's result.
  const doubt = s.state === 'leading' && isPairDoubt(s)
  // VE-352: the same words as the chip. A doubtful pair is "Close", with the reason added (never "In doubt": that is grey).
  const words = statusText(seatStatus(s), (p) => PARTY_NAMES[p])
  const lead = doubt ? `${words} on the VEC's count (final two may differ)` : words
  const share = s.tcp ? `${PARTY_NAMES[s.tcp.a]} ${s.tcp.pctA.toFixed(1)}%` : null
  // FB-182: the hex prints a bare % counted, so the label says what it is on every colour (a declared seat prints none).
  const counted = s.pct !== null && s.state !== 'won' ? `${Math.round(s.pct)}% counted` : null
  let extra = [share, counted].filter(Boolean).join(', ') || null
  if (colour === 'certainty') extra = s.pct === null ? 'Nothing counted yet' : `${Math.round(s.pct)}% counted`
  else if (colour === 'trust') {
    const sw = swingShown(s, st)
    const r = sw === null ? 0 : Math.round(Math.abs(sw) * 10) / 10
    const swing = sw === null || r === 0 ? null : `swing ${r.toFixed(1)} ${sw > 0 ? 'to' : 'from'} Labor`
    extra = [share, swing, counted].filter(Boolean).join(', ') || null
  }
  else if (colour === 'lvc') {
    // VE-297: say why a seat is pale, or how far ahead the coloured side is. The lead line above stays the VEC's count.
    const r = lvcRead(s)
    if (r.kind === 'none') extra = 'Labor v Coalition count not started'
    else if (r.kind === 'other') extra = `${PARTY_NAMES[s.tcp!.a]} v ${s.tcp!.b ? PARTY_NAMES[s.tcp!.b] : 'no other'}: not a Labor v Coalition contest`
    else if (r.kind === 'doubt') extra = 'Final two may be wrong: not shown as Labor v Coalition'
    else extra = `${r.laborAhead ? 'Labor' : 'Coalition'} ahead by ${r.margin.toFixed(1)} points (Labor v ${PARTY_NAMES[r.coalition]})`
  }
  return { name: s.name, leader: s.leader, lead, extra }
}

/**
 * How long a hover waits before its label shows (VE-120). VE-321 (Simon, 29 Nov): the seat card covers part of the map,
 * so it waits 450 ms, letting the viewer see the map first, and there is no instant follow from one seat to the next:
 * each seat waits its own delay. Keyboard focus shows at once.
 */
export const SHOW_DELAY_MS = 450

export function labelDelay({ keyboard }: { keyboard: boolean }): number {
  return keyboard ? 0 : SHOW_DELAY_MS
}

/**
 * VE-325: the facts behind the seat panel's "More about the count", as figures rather than sentences, so the panel can draw
 * them as short labelled rows with coloured party codes and small bars. The rules are the ones the old sentences used
 * (panelLeadLine, swingLine, swingGapLine, tcpBasisLine); only the words changed. Pure, so they are tested without a browser.
 */
import type { DistrictStatic, PartyBucket } from '@vic26/schema'
import { belowSwingMin, swingShown } from './colour'
import { votesRounded } from './panel'
import { isPairDoubt } from './pairNote'
import { PREFS_MIN_SHARE, type Seat } from './seats'

export type LeadFact =
  /** The gap actually counted after preferences, out of `of` votes when known. */
  | { kind: 'counted'; party: PartyBucket; votes: number; of: number | null }
  /** The VE-139 projection: the final-two share applied to every counted vote, rounded, beside the votes still to count. */
  | { kind: 'projected'; party: PartyBucket; votes: number; left: number }

/** Mirrors panelLeadLine: null for a declared seat, a seat with no count after preferences, or a pair that may be the wrong two. */
export function leadFact(s: Seat, pair: { a: number; b: number } | null, formal: number | null): LeadFact | null {
  if (s.state === 'won' || !s.tcp || isPairDoubt(s)) return null
  const party = s.tcp.a
  const total = pair ? pair.a + pair.b : 0
  if (pair && formal && total > 0 && total / formal < PREFS_MIN_SHARE) return { kind: 'counted', party, votes: Math.abs(pair.a - pair.b), of: total }
  if (s.marginCounted && s.marginVotes !== null) return { kind: 'counted', party, votes: s.marginVotes, of: null }
  if (s.marginVotes === null || s.stillToCount === null) return null
  return { kind: 'projected', party, votes: votesRounded(s.marginVotes), left: votesRounded(s.stillToCount) }
}

export type SwingFact =
  /** Labor's two-candidate swing in points (positive: to Labor). */
  | { kind: 'swing'; labor: number }
  /** Not the 2022 pair, so no like-for-like swing. */
  | { kind: 'new'; now: [PartyBucket, PartyBucket]; then: [PartyBucket, PartyBucket] }

/** Mirrors the panel's old swing line (swingLine, then swingGapLine); a pair that may be the wrong two has its own row. */
export function swingFact(s: Seat, st: DistrictStatic | undefined): SwingFact | null {
  const labor = swingShown(s, st)
  if (labor !== null) return { kind: 'swing', labor }
  if (belowSwingMin(s.pct) || !s.tcp?.b || isPairDoubt(s)) return null
  const a = st?.base_tcp_party_a ?? null
  const b = st?.base_tcp_party_b ?? null
  if (!a || !b) return null
  const now = new Set([s.tcp.a, s.tcp.b])
  if (now.has(a) && now.has(b)) return null
  return { kind: 'new', now: [s.tcp.a, s.tcp.b], then: [a, b] }
}

/** Votes counted after preferences out of the formal count (VE-139); null when there is no gap worth showing. */
export function prefsFact(tcpVotes: number, formal: number): { counted: number; of: number; share: number } | null {
  if (tcpVotes <= 0 || formal <= 0 || tcpVotes >= formal) return null
  return { counted: tcpVotes, of: formal, share: tcpVotes / formal }
}

/** "+6.3" or "−20.6": one decimal, with a true minus sign so it lines up with the plus. */
export const signedPts = (n: number): string => `${n < 0 ? '−' : '+'}${(Math.round(Math.abs(n) * 10) / 10).toFixed(1)}`

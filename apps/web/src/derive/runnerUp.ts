/**
 * ADR 0044 (VE-359): the VEC picks each seat's two-candidate pair before counting, and sometimes the pair leaves out the
 * candidate who is second on first preferences while nobody has a majority. The seat's status and colour are unchanged;
 * the panel and card only say so, and keep the pair's margin and swing from reading as the result. VEC data only, no prediction.
 *
 * Per tick the history rows carry party buckets, not candidates, so this reads buckets. The Independent and Other buckets
 * sum several candidates and could outrank a real runner-up without being one, so they are never named.
 */
import type { PartyBucket } from '@vic26/schema'
import { PARTY_NAMES } from '../parties'
import type { FpShare } from './seats'

/** A leader with at least this share of formal first preferences has a majority, so the pair cannot leave out a contender. */
export const FP_MAJORITY_PCT = 50

export interface NoRunnerUp {
  a: PartyBucket
  b: PartyBucket
  /** The party that came second on first preferences and is not in the pair. */
  party: PartyBucket
}

/**
 * The second-placed party when it is outside the pair and the first-preference leader is under 50%; null otherwise.
 * A leader outside the pair is the wrong-pair case (ADR 0041, 0042), which has its own words, so it is null here too.
 */
export function runnerUpOutsidePair(fp: readonly FpShare[], pair: { a: PartyBucket; b: PartyBucket | null } | null): PartyBucket | null {
  if (!pair || !pair.b || fp.length < 2) return null
  const [first, second, third] = [...fp].sort((x, y) => y.votes - x.votes)
  if (!first || !second || first.pct >= FP_MAJORITY_PCT) return null
  // A tie for second means there is no single runner-up to name.
  if (third && third.votes === second.votes) return null
  if (first.party !== pair.a && first.party !== pair.b) return null
  if (second.party === pair.a || second.party === pair.b) return null
  if (second.party === 'IND' || second.party === 'OTH') return null
  return second.party
}

/** The one line the panel and the hover card say for a flagged seat. */
export const runnerUpLine = (n: NoRunnerUp): string =>
  `The VEC is counting ${PARTY_NAMES[n.a]} v ${PARTY_NAMES[n.b]}. ${PARTY_NAMES[n.party]} came second on first preferences and is not in this count.`

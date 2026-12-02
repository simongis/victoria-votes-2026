/**
 * ADR 0043 (VE-354): an early 2CP count reads as Close, led by first preferences. The VEC can publish a two-candidate
 * share from very few votes, sometimes before a single polling place has finished preferences, so the share says nothing
 * about the seat yet. Coverage is the pair's 2CP votes over the formal first-preference votes, both from the VEC's data.
 * We never estimate a 2CP or a winner; we only say how much of the VEC's count is in.
 */
import type { CandidateAttributes, DistrictHistoryRow, PartyBucket } from '@vic26/schema'
import { PARTY_NAMES } from '../parties'

/** Below this share of the formal votes, the VEC's 2CP is an early count. 25% or more: the existing rules apply. */
export const EARLY_2CP_SHARE = 0.25

/** The pair's votes as a share (0 to 1) of formal first-preference votes; null when either is unknown. */
export function tcpCoverage(tcpVotes: number | null | undefined, formalVotes: number): number | null {
  if (tcpVotes === null || tcpVotes === undefined || !(formalVotes > 0)) return null
  return tcpVotes / formalVotes
}

/**
 * The 2CP votes per district: the sum of the candidates' tcp_votes (only the pair has any), or one history row's
 * tcp_total each. A district with no rows, or a null, is left out, so its coverage stays unknown rather than reading as zero.
 */
export function tcpTotalsOf(candidates: readonly Pick<CandidateAttributes, 'district_id' | 'tcp_votes'>[]): Map<number, number> {
  const out = new Map<number, number>()
  for (const c of candidates) if (c.tcp_votes !== null && c.tcp_votes !== undefined) out.set(c.district_id, (out.get(c.district_id) ?? 0) + c.tcp_votes)
  // Zero is unknown too: a partial or lagging publish must not read as "no pair votes counted".
  for (const [id, v] of out) if (!(v > 0)) out.delete(id)
  return out
}

/**
 * Stamps one tick's rows with 2CP votes read separately: the status snapshot's history rows on vic26election_live_view_v2
 * (VE-358), or the candidates layer on a view whose history lacks tcp_total (the first live view, ADR 0036). A row that
 * already carries one keeps it; a district not in `totals` stays unknown.
 */
export function withTcpTotals(rows: readonly DistrictHistoryRow[], totals: ReadonlyMap<number, number>): DistrictHistoryRow[] {
  return rows.map((r) => {
    const t = totals.get(r.district_id)
    return r.tcp_total === null || r.tcp_total === undefined ? (t === undefined ? r : { ...r, tcp_total: t }) : r
  })
}

/** The one line the panel and the hover card say for an early count. */
export const earlyCountLine = (partyName: string): string => `${partyName} ahead on first preferences, early count`
export const earlyCountLineFor = (p: PartyBucket): string => earlyCountLine(PARTY_NAMES[p])

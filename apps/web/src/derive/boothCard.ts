/**
 * VE-330: the polling place hover card and the panel's first-preference block (Simon, 29 Nov, Broadmeadows > Moomba Park).
 * The card is the seat card's shape (VE-321) made for one place: name and seat, ballots counted, the top first preferences
 * as thin bars, the VEC's two-candidate split here and the swing since 2022. Every figure comes from `placePanel`, so the
 * card and the panel always agree. Booth first preferences come in the seven party buckets (no per-candidate figures at a
 * place), so IND and OTH are each the bucket's candidates added together.
 */
import { PARTY_BUCKETS, type PartyBucket } from '@vic26/schema'
import { closedWords } from '../data/closedPlaces'
import { num } from '../format'
import { PARTY_NAMES } from '../parties'
import type { BoothDot } from '../components/booths/dots'
import { outsideWords } from '../components/booths/dots'
import type { PlacePanel, Swing, TwoCp } from './boothPanel'
import { SHORT, type SeatCardBar, type SeatCardText } from './seatCard'

export interface BoothCardText {
  name: string
  /** The seat, muted beside the name ("Several seats" for a centre that serves more than one). */
  seat: string
  /** "1,069 votes" (ballots counted here, informal included), or null before any count. */
  votes: string | null
  fp: SeatCardBar[]
  tcp: SeatCardText['tcp']
  /** "Swing 6.8 to LIB since 2022", or null when the panel has no swing line. */
  swing: string | null
  /** One muted line for the states with no bars or a caveat: closed, closed early, no figures yet, a joint centre. */
  note: string | null
}

const pc = (n: number): string => `${n.toFixed(1)}%`

/** Shares under this are left off the card once the top three are shown; the panel lists every party. */
const CARD_MIN_PCT = 5
const CARD_MAX = 5

/** The card's bars: the top three, then any more above 5% (up to five), so a strong Greens or independent vote is not hidden. */
export function cardFp(fp: PlacePanel['fp']): SeatCardBar[] {
  return fp
    .filter((f, i) => i < 3 || f.pct >= CARD_MIN_PCT)
    .slice(0, CARD_MAX)
    .map((f) => ({ party: f.party, name: SHORT[f.party], pct: pc(f.pct), width: Math.max(0, Math.min(100, f.pct)) }))
}

/** The swing as one short line in party codes, toward whichever side gained. Null for no line: no match, a different pair, or under 0.05 points. */
export function boothSwingLine(s: Swing, two: TwoCp | null, since: string): string | null {
  if (s.kind !== 'moved' || !two || !since) return null
  const r = Math.round(Math.abs(s.points) * 10) / 10
  if (r === 0) return null
  const to = s.points > 0 ? s.party : s.party === two.a ? two.b : two.a
  return `Swing ${r.toFixed(1)} to ${SHORT[to]} since ${since}`
}

/**
 * The card for a hovered or focused dot. `p` is the panel's figures for the place the dot opens; null for a centre whose
 * dot adds several districts' records together, where the dot's own leader and share are all there is to show.
 */
export function boothCard(d: BoothDot, p: PlacePanel | null, since: string): BoothCardText {
  const seat = d.outside ? outsideWords(d.seatName) : d.seatName
  const base: BoothCardText = { name: d.name, seat, votes: null, fp: [], tcp: null, swing: null, note: null }
  if (p?.closed) return { ...base, note: closedWords(p.closed) }
  if (!p) {
    if (d.state !== 'counted' || !d.leader) return { ...base, note: 'No figures yet' }
    return { ...base, votes: `${num.format(d.formal)} votes`, note: `${SHORT[d.leader]} ${d.share}% of first preferences` }
  }
  const joint = d.joint ? `Joint voting centre for ${d.joint} districts` : null
  if (p.state === 'waiting') return { ...base, note: joint ?? 'No figures yet' }
  if (p.state === 'evc-no-result') return { ...base, note: 'No result for this centre yet' }
  const t = p.twoCp
  const tcp = t ? { a: t.a, b: t.b, aName: SHORT[t.a], bName: SHORT[t.b], pctA: t.pctA, aText: pc(t.pctA), bText: pc(100 - t.pctA) } : null
  const early = p.closedEarly ? `Closed early (${p.closedEarly.reason})` : null
  return {
    ...base,
    votes: p.votes === null ? null : `${num.format(p.votes)} votes`,
    fp: cardFp(p.fp),
    tcp,
    swing: p.tooFew ? null : boothSwingLine(p.swing, t, since),
    note: early ?? joint,
  }
}

/**
 * The chip at the top of the polling place panel (VE-330, after the seat panel's VE-325 top): who is ahead here on the
 * VEC's two-candidate count, or who has the most first preferences before that is counted. A party-coloured chip, or a
 * neutral one for a tie. Null before any count here.
 */
export function boothChip(p: PlacePanel): { party: PartyBucket | null; text: string } | null {
  const t = p.twoCp
  if (t) {
    if (t.pctA === 50) return { party: null, text: 'Level here' }
    const lead = t.pctA > 50 ? t.a : t.b
    return { party: lead, text: `${SHORT[lead]} ahead here` }
  }
  const top = p.fp[0]
  return top ? { party: top.party, text: `${SHORT[top.party]} most votes here` } : null
}

export interface BoothFpRow {
  party: PartyBucket
  /** LAB, LIB, ON: the codes the seat panel and the cards use. */
  code: string
  /** The party in words, or who the IND and OTH buckets are (from `bucketLabels`). */
  name: string
  pct: string
  votes: string
  /** The bar's length against the largest share here, 0 to 100. */
  width: number
}

/** The panel's "First preferences" block: every party with a vote here, largest first. */
export function boothFpRows(fp: PlacePanel['fp'], labels: Partial<Record<PartyBucket, string>> = {}): BoothFpRow[] {
  const top = Math.max(0, ...fp.map((f) => f.pct))
  return fp
    .filter((f) => PARTY_BUCKETS.includes(f.party) && f.votes > 0)
    .map((f) => ({ party: f.party, code: SHORT[f.party], name: labels[f.party] ?? PARTY_NAMES[f.party], pct: pc(f.pct), votes: num.format(f.votes), width: top > 0 ? (100 * f.pct) / top : 0 }))
}

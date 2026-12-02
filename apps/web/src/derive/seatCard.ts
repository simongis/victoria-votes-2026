import type { DistrictStatic, PartyBucket } from '@vic26/schema'
import type { Colour } from '../state/view'
import { lvcRead, swingShown } from './colour'
import { changeWords, type ChangeWords } from './changeWords'
import { earlyCountLine } from './earlyCount'
import { runnerUpLine } from './runnerUp'
import { seatLeadWords } from './pairNote'
import type { Seat } from './seats'
import { seatStatus, statusText } from './seatStatus'

/** Simon's abbreviations for the card (29 Nov): LAB and ON read as words, where the VEC's ALP and ONP are codes. */
export const SHORT: Record<PartyBucket, string> = { ALP: 'LAB', LIB: 'LIB', NAT: 'NAT', GRN: 'GRN', ONP: 'ON', IND: 'IND', OTH: 'OTH' }

export interface SeatCardBar {
  party: PartyBucket
  name: string
  pct: string
  /** The bar's length, 0 to 100. */
  width: number
}

export interface SeatCardText {
  name: string
  /** "69.5% counted", or null before any count. */
  counted: string | null
  /** The status chip, in the party's colour (null party: a neutral chip, for "In doubt" only); null when no one leads yet. */
  chip: { party: PartyBucket | null; text: string } | null
  /** The top three first-preference parties. */
  fp: SeatCardBar[]
  /** The VEC's two-candidate count, leader on the left; null when withheld, not in, or one-sided. */
  tcp: { a: PartyBucket; b: PartyBucket; aName: string; bName: string; pctA: number; aText: string; bText: string } | null
  /** VE-348 (ADR 0041): "ON leads on first preferences" when the leader sits outside the VEC's counted pair; null otherwise. */
  fpLead: string | null
  /** VE-348: the label over the two-candidate bar in that same seat ("VEC's early count"); null otherwise. */
  tcpLabel: string | null
  /** ADR 0044 (VE-359): "The VEC is counting A v B. P came second on first preferences and is not in this count."; null for every other seat. */
  noRunnerUp: string | null
  /** The colour story's own figure (Trust's swing, Labor v Coalition's margin); null for the rest. */
  lens: string | null
  /** Words for a seat with nothing in yet. */
  empty: string | null
  /** VE-328: under Changing hands only, the one-line change words (shared with the key and the panel); null in every other view. */
  change: ChangeWords | null
  /**
   * VE-328: under Labor v Coalition. 'lvc': the pair is Labor against the Liberals or Nationals, so the split bar is the story,
   * with the 2022 Labor share and the swing (the same helper the Swing colour uses). 'other': another pair, named. Null elsewhere
   * or when nothing is in. A pair in doubt reads as 'other' here (the bar still shows what the VEC counts).
   */
  lvc: { kind: 'lvc'; base: { party: PartyBucket; pct: string } | null; swing: { text: string; party: PartyBucket } | null } | { kind: 'other'; a: PartyBucket; b: PartyBucket } | null
}

const pc = (n: number): string => `${n.toFixed(1)}%`

/**
 * The chip, from what the app already derives and nothing more (no projection): the colour step (early, likely, firm,
 * won), `close` and `pairDoubt` (the seats the band calls close, and a VEC pair that may be the wrong two), and the 2022
 * holder (`base`). Without a holder to compare with, a likely or firm lead says "ahead". VE-325: the seat panel shows the
 * same chip, so card and panel always agree. Needs a leader.
 */
export function seatChip(s: Seat): { party: PartyBucket | null; text: string } {
  // ADR 0042 (VE-351): no party leads a wrong-pair seat; the words beside the chip name the first-preference leader.
  const st = seatStatus(s)
  if (st.party === null) return { party: null, text: statusText(st, (p) => SHORT[p]) }
  // VE-352: a close seat keeps its party colour and says "Close · ON ahead"; "In doubt" is only for a seat with no leader.
  if (st.kind === 'won' && s.base !== null && s.base !== st.party) return { party: st.party, text: `${SHORT[st.party]} gain (won)` }
  return { party: st.party, text: statusText(st, (p) => SHORT[p]) }
}

/**
 * VE-321: the words and figures on the seat hover card (the ABC's seat popup was the model, made simpler by Simon on
 * 29 Nov). Pure, so the chip rules are tested without a browser.
 */
export function seatCard(s: Seat, colour: Colour, st: DistrictStatic | undefined): SeatCardText {
  const counted = s.pct === null ? null : `${s.pct.toFixed(1)}% counted`
  // A wrong-pair seat (ADR 0042) has no leader but is counted: it keeps its card (chip "In doubt", first preferences, the VEC's early count).
  const shown = s.leader ?? (s.wrongPair ? (s.fpLeader ?? null) : null)
  if (!s.leader && !s.wrongPair) return { name: s.name, counted, chip: null, fp: [], tcp: null, fpLead: null, tcpLabel: null, noRunnerUp: null, lens: null, empty: 'No figures yet', change: colour === 'gains' ? changeWords(s) : null, lvc: null }
  const fp = (s.fp ?? []).slice(0, 3).map((f) => ({ party: f.party, name: SHORT[f.party], pct: pc(f.pct), width: Math.max(0, Math.min(100, f.pct)) }))
  const t = s.tcp
  const tcp = t && t.b && !s.tcpWithheld ? { a: t.a, b: t.b, aName: SHORT[t.a], bName: SHORT[t.b], pctA: t.pctA, aText: pc(t.pctA), bText: pc(100 - t.pctA) } : null
  // The same test the panel uses, so card and panel agree (VE-325). The leader is the outsider in this case (ADR 0041).
  const leadWords = seatLeadWords(s)
  // ADR 0043: an early 2CP count names the first-preference leader the same way (the panel says it too).
  const fpLead = s.earlyCount && shown ? earlyCountLine(SHORT[shown]) : leadWords && shown ? `${SHORT[shown]} ${leadWords}` : null
  const tcpLabel = fpLead && tcp ? "VEC's early count" : null
  let lens: string | null = null
  if (colour === 'trust') {
    const sw = s.noRunnerUp ? null : swingShown(s, st) // ADR 0044: the pair's swing is not the seat's result
    const r = sw === null ? 0 : Math.round(Math.abs(sw) * 10) / 10
    lens = sw === null || r === 0 ? null : `Swing ${r.toFixed(1)} ${sw > 0 ? 'to' : 'from'} Labor`
  }
  let lvc: SeatCardText['lvc'] = null
  if (colour === 'lvc' && s.tcp?.b) {
    const r = lvcRead(s)
    if (r.kind === 'lvc') {
      // 2022 Labor share of the final two; swing is Labor's, signed, so the sign names the side it moved to.
      const ba = st?.base_tcp_party_a, bp = st?.base_tcp_pct_a
      const base = st && ba && bp != null && (ba === 'ALP' || st.base_tcp_party_b === 'ALP') ? { party: 'ALP' as PartyBucket, pct: (ba === 'ALP' ? bp : 100 - bp).toFixed(1) } : null
      const sw = s.noRunnerUp ? null : swingShown(s, st) // ADR 0044: the pair's swing is not the seat's result
      const v = sw === null ? 0 : Math.round(Math.abs(sw) * 10) / 10
      const toCoalition = r.coalition
      lvc = { kind: 'lvc', base, swing: sw === null || v === 0 ? null : { text: `swing ${v.toFixed(1)} to ${SHORT[sw > 0 ? 'ALP' : toCoalition]}`, party: sw > 0 ? 'ALP' : toCoalition } }
    } else lvc = { kind: 'other', a: s.tcp.a, b: s.tcp.b }
  }
  return { name: s.name, counted, chip: seatChip(s), fp, tcp, fpLead, tcpLabel, noRunnerUp: s.noRunnerUp ? runnerUpLine(s.noRunnerUp) : null, lens, empty: null, change: colour === 'gains' ? changeWords(s) : null, lvc }
}

/**
 * The stage's colour chips (ADR 0018): how the 88 seats are filled, whatever the shape. Leader is the shared party
 * encoding; Trust (M2) and Certainty (L1) come from the bake-off lenses in prototypes/lenses and keep their cuts so
 * the app and the prototypes agree. Everything here is pure: a seat in, a colour and a blur band out.
 */
import type { DistrictStatic, PartyBucket } from '@vic26/schema'
import { IN_DOUBT_ALPHA, inDoubtRgb, leaderRgb, leadStep, seatRgb, stepRgb, type Rgb } from '../views/encoding'
import type { Palette } from '../theme/theme'
import { GAINS_KEEP } from './gains'
import { changeState } from './changeWords'
import { swingOf } from './list'
import type { Colour } from '../state/view'
import type { Seat } from './seats'

export type { Colour }
export const COLOURS: readonly { colour: Colour; label: string }[] = [
  { colour: 'leader', label: 'Leader' },
  // The id stays `trust` (URL, state, types); only the word a viewer reads changed (FB-127).
  { colour: 'trust', label: 'Swing' },
  // VE-156: which seats changed hands. Offered once one has (StageControls, App); the id is the URL value too.
  { colour: 'gains', label: 'Changing hands' },
  // VE-297: who leads the Labor v Coalition seats, by margin; every other seat is pale.
  { colour: 'lvc', label: 'Labor v Coalition' },
  // How sure is folded into Leader's three steps (VE-127, FB-143). The `certainty` colour and its blur stay in the code, reachable from state but not offered.
]

/** Counted steps (VE-97, prototype variant C): under 25%, 25 to 50, 50 to 75, 75 and over. A finished seat ends near 85 to 90%, so the top step is "most counted", never "all". */
export const COUNTED_EDGES = [25, 50, 75] as const
/** Strength of the Counted ink over the paper at each step. */
export const COUNTED_ALPHA = [0.3, 0.55, 0.8, 1] as const
export const COUNTED_LABELS = ['Under 25%', '25 to 50%', '50 to 75%', '75% or more'] as const
export type CountedStep = 0 | 1 | 2 | 3
export const countedStep = (pct: number | null | undefined, cuts: readonly [number, number, number] = COUNTED_EDGES): CountedStep | null =>
  pct === null || pct === undefined ? null : pct < cuts[0] ? 0 : pct < cuts[1] ? 1 : pct < cuts[2] ? 2 : 3

/** Where the four Counted steps cut, and what each is called (VE-170). */
export interface CountedScale {
  /** Compared with a seat's raw percentage, as COUNTED_EDGES is. */
  cuts: readonly [number, number, number]
  labels: readonly [string, string, string, string]
  /** The key's own short forms. */
  short: readonly [string, string, string, string]
}
export const NIGHT_SCALE: CountedScale = {
  cuts: COUNTED_EDGES,
  labels: COUNTED_LABELS,
  short: ['<25%', '25-50', '50-75', '75%+'],
}

const span = (from: number, to: number): string => (from === to ? `${from}%` : `${from} to ${to}%`)

/**
 * The Counted steps for the seats on show (VE-170, review finding 7). Through the night they are the fixed 25, 50, 75.
 * Once every seat is declared the figure is turnout and 87 of 88 seats sit above 75, so the steps are spread over the
 * range the seats really have: whole-number edges, four steps of about equal width, from the lowest seat to the highest.
 * A seat that rounds to zero is left out so one with no figures cannot stretch the range. A seat sorts by the number its
 * hex prints (the rounded percentage), so each cut sits half a point below its whole-number edge.
 */
export function countedScale(pcts: Iterable<number | null | undefined>, final: boolean): CountedScale {
  if (!final) return NIGHT_SCALE
  const whole: number[] = []
  for (const p of pcts) {
    const r = p === null || p === undefined || !Number.isFinite(p) ? 0 : Math.round(p)
    if (r > 0) whole.push(r)
  }
  if (whole.length === 0) return NIGHT_SCALE
  const lo = Math.min(...whole)
  const hi = Math.max(...whole)
  const width = hi - lo + 1
  // max(i, ...) keeps the edges strictly rising even when every seat has the same figure, so no step is ever empty or repeated.
  const edge = (i: number): number => lo + Math.max(i, Math.round((i * width) / 4))
  const [e1, e2, e3] = [edge(1), edge(2), edge(3)] as const
  const ranges: [number, number][] = [[lo, e1 - 1], [e1, e2 - 1], [e2, e3 - 1], [e3, hi]]
  const label = ([a, b]: [number, number]): string => (b < a ? `${a}% or more` : span(a, b))
  const shortOf = ([a, b]: [number, number]): string => (b < a ? `${a}%+` : a === b ? `${a}%` : `${a}-${b}`)
  const labels = ranges.map(label) as unknown as CountedScale['labels']
  return {
    cuts: [e1 - 0.5, e2 - 0.5, e3 - 0.5],
    labels,
    short: ranges.map(shortOf) as unknown as CountedScale['short'],
  }
}

/**
 * The Counted lens's one ink (VE-104). Strength of a party colour means "firm" only, so Counted never uses party
 * colour: a navy on a light paper, a light blue on a dark one, so the ramp reads on both themes.
 */
export const COUNTED_INK_LIGHT: Rgb = [24, 52, 98]
export const COUNTED_INK_DARK: Rgb = [150, 188, 235]
export function countedInk(pal: Palette): Rgb {
  const luma = 0.299 * pal.paper[0] + 0.587 * pal.paper[1] + 0.114 * pal.paper[2]
  return luma < 128 ? COUNTED_INK_DARK : COUNTED_INK_LIGHT
}
/** A seat's Counted fill: the ink at its step's strength over the paper, or the no-result fill with no count at all. */
export function countedRgb(pct: number | null | undefined, pal: Palette, cuts: readonly [number, number, number] = COUNTED_EDGES): Rgb {
  const step = countedStep(pct, cuts)
  return step === null ? pal.noResult : fade(countedInk(pal), COUNTED_ALPHA[step], pal.paper)
}

/** A swing within this many points of zero is "flat" (the prototype's district edge). */
export const SWING_EDGE = 0.75
/** 2CP margin cuts in points: tight under 10, mid under 25, safe beyond. */
export const MARGIN_EDGES = [10, 25] as const
/** [margin row][swing column]: tight to safe down the rows; against Labor (blue), flat (grey-violet), toward Labor (red) across. */
export const TRUST_PALETTE: readonly (readonly string[])[] = [
  ['#c9d6ee', '#e3e3e3', '#f2c4c6'],
  ['#8aa6d8', '#b9b4c4', '#e08a90'],
  ['#3f66b0', '#7d7487', '#c0313a'],
]
/**
 * A seat with a leader but no margin or swing to show (no Labor candidate, a changed pairing, 2CP withheld, Labor v Greens).
 * VE-293 (FB-289): was a mid grey that read as "no change"; now very pale paper, a faint grey over the paper, so it sits behind
 * every swing colour. `TRUST_NA` is the grey and `TRUST_NA_ALPHA` how much of it shows; the key draws it with an outline.
 */
export const TRUST_NA = '#808080'
export const TRUST_NA_ALPHA = 0.1
export const trustNaRgb = (pal: Palette): Rgb => fade(hexRgb(TRUST_NA), TRUST_NA_ALPHA, pal.paper)
/**
 * Share counted below which a seat's swing is not shown (VE-98). Measured on the 2022 replay, where the baseline is the
 * 2022 result so every shown swing is early-count bias: the median error halves from 30 to 50% counted and then
 * plateaus (90th percentile 2.2 to 2.3 points from 50 to 70%). 50% of enrolment is about 57% of turnout, close to the
 * ABC and AP rule (70% of expected turnout, about 61% of enrolment); 70 would hatch nearly every seat all night, since
 * districts top out near 75% on the night. See docs/research/swing-threshold.md.
 */
export const SWING_MIN_PCT = 50
/** Hatched "too early to compare" seats: the stripe colour reads on light or dark paper; the base is a faint grey. */
export const HATCH_STRIPE = 'rgba(110, 110, 120, 0.7)'
export const HATCH_BASE = '#d4d4d4'
export const HATCH_BASE_ALPHA = 0.35
export const HATCH_ID = 'trust-hatch'
/**
 * VE-254 (F2): "no figures yet" is a pale fill with grey stripes, so it cannot be mistaken for a seat an Other candidate
 * leads (a flat mid grey at the Early lead step looked the same as the old flat no-result grey). Applies under Leader and Gains.
 */
export const EMPTY_ALPHA = 0.3
export const EMPTY_STRIPE = 'rgba(110, 110, 120, 0.6)'
/** Share counted at which a Trust seat is fully opaque (districts top out near 75% of enrolment counted). */
export const TRUST_FULL_AT = 75
export const TRUST_MIN_ALPHA = 0.1

/** Blur radius in screen pixels for each Certainty band: under 30% counted, 30 to 70%, 70% and over. */
export const BLUR_PX = [14, 5, 0] as const
export type Band = 0 | 1 | 2
export const certaintyBand = (pct: number | null | undefined): Band => ((pct ?? 0) < 30 ? 0 : (pct ?? 0) < 70 ? 1 : 2)

/** The 2CP margin in points: the gap between the two candidates' shares. */
export const marginOfTcp = (pctA: number | null | undefined): number | null => (pctA === null || pctA === undefined ? null : Math.abs(2 * (pctA - 50)))

export interface TrustCell {
  /** 0 tight, 1 mid, 2 safe. */
  margin: 0 | 1 | 2
  /** 0 against Labor, 1 flat, 2 toward Labor. */
  swing: 0 | 1 | 2
}

export function trustCell(swing: number | null, margin: number | null): TrustCell | null {
  if (swing === null || margin === null) return null
  return {
    margin: margin < MARGIN_EDGES[0] ? 0 : margin < MARGIN_EDGES[1] ? 1 : 2,
    swing: swing < -SWING_EDGE ? 0 : swing > SWING_EDGE ? 2 : 1,
  }
}

/** Seats that must be past SWING_MIN_PCT before the Trust chip enables: fewer and the map is nearly all hatched (VE-104). */
export const TRUST_MIN_SEATS = 10
export const trustReady = (seats: Iterable<{ pct: number | null }>): boolean => {
  let n = 0
  for (const s of seats) if (!belowSwingMin(s.pct) && ++n >= TRUST_MIN_SEATS) return true
  return false
}

/** Whether a seat is too early for its swing to mean anything. */
export const belowSwingMin = (pct: number | null | undefined): boolean => (pct ?? 0) < SWING_MIN_PCT

export const trustAlpha = (pct: number | null | undefined): number =>
  TRUST_MIN_ALPHA + (1 - TRUST_MIN_ALPHA) * Math.min(1, Math.max(0, (pct ?? 0) / TRUST_FULL_AT))

/**
 * VE-297: Labor v Coalition fill. Margin is the gap between the two candidates' shares (marginOfTcp), cut at 2, 6, 12 and 20
 * points into five steps (the pendulum's marginal under 6 and safe over 10 points of share, as gaps: 12 and 20; the AEC's close seat is under 6); each step is the leader's party colour mixed over the paper at LVC_ALPHA. Both Coalition parties
 * use the Liberal blue, the two-party-preferred convention.
 */
export const LVC_EDGES = [2, 6, 12, 20] as const
export const LVC_ALPHA = [0.25, 0.45, 0.65, 0.85, 1] as const
export const LVC_LABELS = ['Under 2 points', '2 to 6', '6 to 12', '12 to 20', '20 or more'] as const
export const lvcStep = (margin: number): 0 | 1 | 2 | 3 | 4 => (margin < LVC_EDGES[0] ? 0 : margin < LVC_EDGES[1] ? 1 : margin < LVC_EDGES[2] ? 2 : margin < LVC_EDGES[3] ? 3 : 4)

/** One step of the Labor (red) or Coalition (blue) margin ramp; the seats and the key share it. */
export const lvcRgb = (laborAhead: boolean, step: 0 | 1 | 2 | 3 | 4, pal: Palette): Rgb => fade(pal.party[laborAhead ? 'ALP' : 'LIB'], LVC_ALPHA[step]!, pal.paper)

/**
 * VE-297: what the Labor v Coalition colour says about a seat, shared by the paint and the hover label. Only a count that is
 * Labor against the Liberals or Nationals is coloured; none = no two-candidate figures yet; other = another pair is in the
 * final two; doubt = that pair may be the wrong two (VE-224). A declared seat goes to the VEC's winner (ADR 0034): the last
 * count's pair can sit the other way on a razor-thin seat (2022 Hastings-type case: 50.12 for the loser).
 */
export type LvcRead = { kind: 'none' } | { kind: 'other' } | { kind: 'doubt' } | { kind: 'lvc'; laborAhead: boolean; margin: number; coalition: PartyBucket }
export function lvcRead(s: Seat): LvcRead {
  const t = s.tcp
  if (!t) return { kind: 'none' }
  if (!t.b || !isLaborVCoalition(t)) return { kind: 'other' }
  if (s.wrongPair || pairInDoubt(s)) return { kind: 'doubt' }
  const winnerSide = s.state === 'won' && s.leader && (t.a === s.leader || t.b === s.leader) ? s.leader === 'ALP' : null
  const laborAhead = winnerSide ?? (t.pctA === 50 ? s.leader === 'ALP' || t.a === 'ALP' : (t.a === 'ALP') === t.pctA > 50)
  return { kind: 'lvc', laborAhead, margin: marginOfTcp(t.pctA) ?? 0, coalition: t.a === 'ALP' ? t.b : t.a }
}

/** VE-261 (F3): Labor against Liberal or Nationals, either way round (the same test as derive/arrows.ts). */
const isLaborVCoalition = (t: NonNullable<Seat['tcp']>): boolean =>
  (t.a === 'ALP' && (t.b === 'LIB' || t.b === 'NAT')) || (t.b === 'ALP' && (t.a === 'LIB' || t.a === 'NAT'))

/**
 * Labor's two-candidate swing since the baseline, in points. The history rows carry no first-preference swing, so
 * this is the 2CP swing measured from Labor's side; a seat with no Labor candidate (or no comparable baseline) has none.
 */
function rawLaborSwing(s: Seat, st: DistrictStatic | undefined): number | null {
  const sw = swingOf(s, st)
  if (!sw || !s.tcp) return null
  if (s.tcp.a === 'ALP') return sw.pts
  if (s.tcp.b === 'ALP') return -sw.pts
  return null
}

/**
 * How far, in points of first preferences, a party outside the VEC's pair must lead the weaker of the pair before the pair
 * is doubted (VE-226 tuning on the 2022 replay). The pairs the VEC later redid led by 6.2 to 18.9 points when flagged
 * (Albert Park, Melton, Brighton, Point Cook, Werribee; Shepparton's was wrong and never redone, 11.5 to 11.9). Right pairs
 * where the third overtook on preferences led by at most 2.1 (Kew, Hawthorn); South-West Coast, never redone, by up to 5.2.
 * One election, so a floor, not a law; a close three-way race is common and is not a wrong pair.
 */
export const PAIR_DOUBT_PTS = 6

/**
 * VE-224 pair check (docs/research/swing-three-way-2026-11-20.md, section 6): past the swing threshold, a party outside the
 * VEC's pair more than PAIR_DOUBT_PTS ahead of one member of it on first preferences means the VEC may be counting the
 * wrong two (Melton 2022: Labor v independent while the Liberal ran 7.4 points ahead of the independent). Such a seat's
 * swing is not comparable. The catch-all Other bucket is left out (it lumps unrelated candidates); a withheld count has its
 * own words. Leader and tally rules are untouched.
 */
export function pairInDoubt(s: Seat): boolean {
  const tcp = s.tcp
  if (belowSwingMin(s.pct) || !tcp || !tcp.b || s.tcpWithheld) return false
  // Seats built without first preferences (some views' fixtures, a source that has none) have nothing to check.
  const fp = s.fp ?? []
  const share = (p: PartyBucket): number => fp.find((f) => f.party === p)?.pct ?? 0
  const weaker = Math.min(share(tcp.a), share(tcp.b))
  return fp.some((f) => f.party !== 'OTH' && f.party !== tcp.a && f.party !== tcp.b && f.pct - weaker > PAIR_DOUBT_PTS)
}

/** Labor's swing, or null while too little is counted for it to mean anything (VE-98), or while the pair looks wrong (VE-224). Anything that shows swing goes through this. */
export function swingShown(s: Seat, st: DistrictStatic | undefined): number | null {
  return belowSwingMin(s.pct) || pairInDoubt(s) ? null : rawLaborSwing(s, st)
}
/** Kept as the name the Trust fill used; it is the honest swing. */
export const laborSwing = swingShown

const hexRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Opacity is baked in by mixing with the paper, so canvas, SVG and map fills all agree and stay opaque. */
const fade = (c: Rgb, alpha: number, paper: Rgb): Rgb => [0, 1, 2].map((i) => Math.round(paper[i]! + (c[i]! - paper[i]!) * alpha)) as Rgb

/** How much of a seat's colour a faded seat loses to grey (the pick's "desaturate"), and how much of the result stays out of the paper. */
export const PICK_DESATURATE = 0.8
export const PICK_KEEP = 0.15

/**
 * A seat outside the pick (ADR 0023): drained of most of its colour, then faded towards the paper. Simon asked for
 * the fade of the old dim plus a desaturate, so the shape still reads but the colour no longer competes with the picked seats.
 * The keep is small on purpose (VE-93): a firm fill is far from the paper, so a larger keep left it a mid grey that still
 * shouted; at 0.15 every faded seat lands in a narrow band near the paper and strong stays only slightly further out than pale.
 */
export function fadeGreyRgb(rgb: Rgb, pal: Palette): Rgb {
  const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
  return [0, 1, 2].map((i) => {
    const grey = rgb[i]! + (luma - rgb[i]!) * PICK_DESATURATE
    return Math.round(pal.paper[i]! + (grey - pal.paper[i]!) * PICK_KEEP)
  }) as Rgb
}

/**
 * The old two-step fill: pale while a seat is only leading, full party colour once firm or won. Leader now uses three
 * steps (VE-127); this stays for the unoffered How sure colour, which adds blur on top.
 */
export const strengthRgb = (s: Seat | undefined, pal: Palette): Rgb => seatRgb(s, pal)

export interface SeatPaint {
  rgb: Rgb
  /** Certainty blur band; 2 (sharp) for every other colour. */
  band: Band
  /** Picked: a pick is in play and this seat is in it. Map and Hex outline exactly these seats (and nothing else at rest). */
  lit: boolean
  /** Trust only: too early to compare, so drawn as a light hatch over the paper rather than a swing colour. */
  hatch: boolean
  /** VE-254 (F2): a seat with no figures yet under Leader or Gains: pale, with stripes drawn over it. Left out otherwise. */
  empty?: true
  /** Gains only (VE-156): a seat that changed hands and is kept by the tapped party. Drawn lifted, with a heavier edge, above every other seat. Left out otherwise. */
  gain?: true
  /** Changing hands only (VE-326): another party is ahead but not settled. The 2022 holder, whose colour draws the dashed edge. Left out otherwise. */
  dash?: PartyBucket
}

/**
 * ADR 0042 (VE-351): the fill of a seat whose VEC pair leaves out the first-preference leader. The no-result grey at this
 * strength over the paper: paler than the plain grey Changing hands uses for "no change", and without the "no figures" stripes.
 */
export { IN_DOUBT_ALPHA, inDoubtRgb }

/** Changing hands (VE-326): a party's colour kept at GAINS_KEEP over the paper, the pale fill of a seat another party leads but has not settled. */
export function gainsTintRgb(p: PartyBucket, pal: Palette): Rgb {
  return [0, 1, 2].map((i) => Math.round(pal.paper[i]! + (pal.party[p][i]! - pal.paper[i]!) * GAINS_KEEP)) as Rgb
}

/**
 * `inFocus` is whether the seat is in the pick (or no pick); `picking` says a pick is actually in play, so a seat in
 * it is `lit` (outlined) and one outside it fades. Older callers pass only `inFocus`: seats outside still fade.
 */
export function seatPaint(s: Seat | undefined, st: DistrictStatic | undefined, colour: Colour, pal: Palette, inFocus: boolean, picking = false, gainsParty: PartyBucket | null = null): SeatPaint {
  let rgb: Rgb
  let band: Band = 2
  let hatch = false
  let gain = false
  let dash: PartyBucket | undefined
  if (colour === 'gains') {
    // VE-326 (Simon, 29 Nov): change only. Changed hands keeps the Leader steps of the new party, lifted with the dark edge;
    // another party ahead but not settled is a pale tint of that leader with a dashed edge in the holder's colour; a seat
    // its 2022 holder leads is the quiet neutral grey. With a party tapped, only that party's changed and ahead seats keep
    // their colour. changeState is the one rule, shared with the key's counts and the change words.
    const state = changeState(s)
    const kept = gainsParty === null || s?.leader === gainsParty
    if (s?.leader && state === 'changed' && kept) {
      // Firm or won: full colour. A Likely lead: the Likely step, never the faint Early step, so a changed seat stands out all night (the cards say "leads").
      rgb = leadStep(s) === 2 ? leaderRgb(s, pal) : stepRgb(s.leader, 1, pal)
      gain = true
    } else if (s?.leader && state === 'ahead' && kept) {
      rgb = gainsTintRgb(s.leader, pal)
      dash = s.base ?? undefined
    } else {
      rgb = pal.noResult
    }
  } else if (colour === 'trust' && s?.leader) {
    // Too early only when a swing could exist later: no 2CP yet, or a comparable pairing. A changed pairing never will, so it stays grey.
    // VE-261 (F3): only Labor v Liberal or Nationals carries the swing colour, as the Swing lens does (derive/arrows.ts). Labor v
    // Greens and the rest are the "other contest" grey: "away from Labor" must not be painted Liberal blue.
    const laborV = s.tcp === null || isLaborVCoalition(s.tcp)
    hatch = laborV && belowSwingMin(s.pct) && (s.tcp === null || rawLaborSwing(s, st) !== null)
    const cell = laborV ? trustCell(swingShown(s, st), marginOfTcp(s.tcp?.pctA)) : null
    rgb = hatch ? fade(hexRgb(HATCH_BASE), HATCH_BASE_ALPHA, pal.paper) : (cell ? fade(hexRgb(TRUST_PALETTE[cell.margin]![cell.swing]!), trustAlpha(s.pct), pal.paper) : trustNaRgb(pal))
  } else if (colour === 'lvc') {
    // VE-297: no figures yet is striped below; another pair, or a pair that may be the wrong two (VE-224), is pale and never a certain red or blue.
    const r = s ? lvcRead(s) : null
    rgb = r?.kind === 'lvc' ? lvcRgb(r.laborAhead, lvcStep(r.margin), pal) : trustNaRgb(pal)
  } else if (colour === 'leader') {
    // VE-127: faint (early lead), mid (likely), solid (firm or won); the tick marks won. No blur: nobody else blurs, and steps read at a glance.
    rgb = leaderRgb(s, pal)
  } else {
    rgb = strengthRgb(s, pal)
    if (colour === 'certainty' && s?.leader) band = certaintyBand(s.pct)
  }
  // ADR 0042 (VE-351): a wrong-pair seat is in doubt under every colour, never a party's, and never "no figures yet" (no stripes).
  const wrong = s?.wrongPair === true
  if (wrong) rgb = inDoubtRgb(pal)
  // VE-254 (F2): paler than the flat no-result grey, and striped by the views.
  const empty = !wrong && (colour === 'lvc' ? !s?.tcp : !s?.leader && (colour === 'leader' || colour === 'gains'))
  if (empty) rgb = fade(pal.noResult, EMPTY_ALPHA, pal.paper)
  return { rgb: inFocus ? rgb : fadeGreyRgb(rgb, pal), band, lit: picking && inFocus, hatch: hatch && inFocus, ...(empty && inFocus ? { empty: true as const } : {}), ...(gain && inFocus ? { gain: true as const } : {}), ...(dash && inFocus ? { dash } : {}) }
}

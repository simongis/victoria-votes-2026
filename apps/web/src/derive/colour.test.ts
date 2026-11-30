import { describe, expect, it } from 'vitest'
import type { DistrictStatic } from '@vic26/schema'
import { readPalette } from '../theme/theme'
import type { Seat } from './seats'
import { GAINS_KEEP } from './gains'
import { BLUR_PX, COLOURS, COUNTED_ALPHA, countedInk, countedRgb, countedScale, countedStep, TRUST_MIN_SEATS, trustReady, SWING_MIN_PCT, trustNaRgb, TRUST_PALETTE, certaintyBand, gainsTintRgb, laborSwing, marginOfTcp, seatPaint, strengthRgb, swingShown, trustAlpha, trustCell, lvcStep, LVC_ALPHA, inDoubtRgb } from './colour'

const pal = readPalette(
  (n) => ({ '--party-alp': '#ff0000', '--map-tint-base': '#ffffff', '--map-tint-amount': '0.5', '--map-no-result': '#eeeeee', '--map-paper': '#000000' })[n] ?? '',
)
const st = (over: Partial<DistrictStatic> = {}) => ({ base_tcp_party_a: 'ALP', base_tcp_party_b: 'LIB', base_tcp_pct_a: 55, ...over }) as DistrictStatic
const seat = (over: Partial<Seat> = {}): Seat => ({ leader: 'ALP', state: 'firm', tcp: { a: 'ALP', b: 'LIB', pctA: 60 }, pct: 75, ...over }) as Seat
const rgbOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

describe('trust map cells', () => {
  it('measures the 2CP margin as 2 x (share - 50)', () => {
    expect(marginOfTcp(60)).toBeCloseTo(20)
    expect(marginOfTcp(40)).toBeCloseTo(20)
    expect(marginOfTcp(null)).toBeNull()
  })
  it('cuts margin at 10 and 25 points and swing at plus or minus 0.75 (flat inside)', () => {
    expect(trustCell(-1, 5)).toEqual({ margin: 0, swing: 0 })
    expect(trustCell(0.5, 5)).toEqual({ margin: 0, swing: 1 })
    expect(trustCell(1, 12)).toEqual({ margin: 1, swing: 2 })
    expect(trustCell(0, 30)).toEqual({ margin: 2, swing: 1 })
    expect(trustCell(-0.75, 10)).toEqual({ margin: 1, swing: 1 })
  })
  it('has no cell when either figure is missing', () => {
    expect(trustCell(null, 5)).toBeNull()
    expect(trustCell(1, null)).toBeNull()
  })
  it('opacity runs 0.1 at nothing counted to 1 at 75 percent', () => {
    expect(trustAlpha(0)).toBeCloseTo(0.1)
    expect(trustAlpha(75)).toBe(1)
    expect(trustAlpha(90)).toBe(1)
    expect(trustAlpha(37.5)).toBeCloseTo(0.55)
    expect(trustAlpha(null)).toBeCloseTo(0.1)
  })
})

describe('labor swing', () => {
  it('is the leader swing when Labor leads, minus it when Labor is the other candidate', () => {
    expect(laborSwing(seat(), st())).toBeCloseTo(5)
    const lib = seat({ leader: 'LIB', tcp: { a: 'LIB', b: 'ALP', pctA: 52 } })
    expect(laborSwing(lib, st({ base_tcp_party_a: 'LIB', base_tcp_party_b: 'ALP', base_tcp_pct_a: 50 }))).toBeCloseTo(-2)
  })
  it('is null with no Labor candidate or no comparable baseline', () => {
    expect(laborSwing(seat({ leader: 'LIB', tcp: { a: 'LIB', b: 'GRN', pctA: 52 } }), st({ base_tcp_party_a: 'LIB', base_tcp_party_b: 'GRN' }))).toBeNull()
    expect(laborSwing(seat({ tcp: null }), st())).toBeNull()
    expect(laborSwing(seat({ tcp: { a: 'ALP', b: 'GRN', pctA: 60 } }), st())).toBeNull()
  })
})

describe('swing honesty (VE-98)', () => {
  it('shows the swing at or above the threshold and holds it back below', () => {
    expect(swingShown(seat({ pct: SWING_MIN_PCT }), st())).toBeCloseTo(5)
    expect(swingShown(seat({ pct: SWING_MIN_PCT - 0.01 }), st())).toBeNull()
    expect(swingShown(seat({ pct: 0 }), st())).toBeNull()
    expect(swingShown(seat({ pct: null as never }), st())).toBeNull()
  })
  it('is still null with no comparable pairing or no Labor candidate, however much is counted', () => {
    expect(swingShown(seat({ pct: 90, tcp: null }), st())).toBeNull()
    expect(swingShown(seat({ pct: 90, tcp: { a: 'ALP', b: 'GRN', pctA: 60 } }), st())).toBeNull()
    expect(swingShown(seat({ pct: 90, leader: 'LIB', tcp: { a: 'LIB', b: 'GRN', pctA: 52 } }), st({ base_tcp_party_a: 'LIB', base_tcp_party_b: 'GRN' }))).toBeNull()
  })
})

describe('counted steps (VE-97)', () => {
  it('cuts at 25, 50 and 75 percent, lower edge inclusive', () => {
    expect([0, 24.9, 25, 49.9, 50, 74.9, 75, 90].map((p) => countedStep(p))).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
  it('has no step without a count', () => {
    expect(countedStep(null)).toBeNull()
    expect(countedStep(undefined)).toBeNull()
  })
  it('keeps the prototype strengths, rising', () => {
    expect(COUNTED_ALPHA).toEqual([0.3, 0.55, 0.8, 1])
  })
  it('fills in one neutral ink at the step strength over the paper, whatever the leader', () => {
    // pal: paper black, so a dark ground gets the light ink.
    const ink = countedInk(pal)
    expect(countedRgb(10, pal)).toEqual(ink.map((c) => Math.round(c * 0.3)))
    expect(countedRgb(60, pal)).toEqual(ink.map((c) => Math.round(c * 0.8)))
    expect(countedRgb(80, pal)).toEqual(ink)
  })
  it('uses a light ink on a dark paper and a dark ink on a light one', () => {
    const light = readPalette((n) => ({ '--map-paper': '#ffffff' })[n] ?? '')
    expect(countedInk(light)[0]).toBeLessThan(80)
    expect(countedInk(pal)[0]).toBeGreaterThan(100)
  })
  it('uses the no-result fill for a seat with no count', () => {
    expect(countedRgb(null, pal)).toEqual([238, 238, 238])
  })
  it('offers four chips: Leader, Swing, Gains and Labor v Coalition (VE-156); How sure is folded into Leader (VE-127)', () => {
    expect(COLOURS.map((c) => c.colour)).toEqual(['leader', 'trust', 'gains', 'lvc'])
  })
})

describe('when the chips apply (VE-104)', () => {
  const pcts = (n: number, pct: number) => Array.from({ length: n }, () => ({ pct }))
  it('Trust waits for 10 seats at or past the swing threshold', () => {
    expect(TRUST_MIN_SEATS).toBe(10)
    expect(trustReady([...pcts(9, SWING_MIN_PCT), ...pcts(70, SWING_MIN_PCT - 0.1)])).toBe(false)
    expect(trustReady([...pcts(10, SWING_MIN_PCT), ...pcts(70, 0)])).toBe(true)
    expect(trustReady([{ pct: null }, ...pcts(9, 80)])).toBe(false)
  })
})

describe('certainty bands', () => {
  it('0 to 30 blurred, 30 to 70 softer, 70 and over sharp', () => {
    expect([0, 29.9, 30, 69.9, 70, 100].map(certaintyBand)).toEqual([0, 0, 1, 1, 2, 2])
    expect(certaintyBand(null)).toBe(0)
    expect(BLUR_PX).toEqual([14, 5, 0])
  })
})

describe('seatPaint', () => {
  it('a seat with no figures is a pale hatched "empty" seat under Leader and Gains, never a flat grey that Other leaders share (VE-254, F2)', () => {
    const none = seat({ leader: null, state: 'none', tcp: null, pct: null })
    const p = seatPaint(none, st(), 'leader', pal, true)
    expect(p.empty).toBe(true)
    expect(p.rgb).toEqual([71, 71, 71]) // the no-result grey faded 70% towards the (black) paper
    expect(seatPaint(none, st(), 'gains', pal, true).empty).toBe(true)
    expect(seatPaint(none, st(), 'certainty', pal, true).empty).toBeUndefined()
    expect(seatPaint(seat(), st(), 'leader', pal, true).empty).toBeUndefined()
    expect(seatPaint(none, st(), 'leader', pal, false).empty).toBeUndefined()
  })
  it('leader colour is the shared encoding and always sharp', () => {
    expect(seatPaint(seat(), st(), 'leader', pal, true)).toEqual({ rgb: [255, 0, 0], band: 2, lit: false, hatch: false })
  })
  it('leader runs faint, mid, solid (VE-127), and never blurs', () => {
    const early = seatPaint(seat({ state: 'leading', pct: 10 }), st(), 'leader', pal, true)
    // ADR 0033: the mid step is a Likely seat (count, margin and preferences), not a count alone.
    expect(seatPaint(seat({ state: 'leading', pct: 50 }), st(), 'leader', pal, true).rgb).toEqual([255, 128, 128])
    const likely = seatPaint(seat({ state: 'leading', pct: 50, likely: true }), st(), 'leader', pal, true)
    expect(early.rgb).toEqual([255, 128, 128])
    expect(likely.rgb).toEqual([255, 42, 42])
    expect(seatPaint(seat({ state: 'firm', pct: 50 }), st(), 'leader', pal, true).rgb).toEqual([255, 0, 0])
    expect(seatPaint(seat({ state: 'won' }), st(), 'leader', pal, true).rgb).toEqual([255, 0, 0])
    expect(early.band).toBe(2)
    expect(likely.band).toBe(2)
  })
  it('how sure keeps the pale tone for a leading seat, so it alone carries certainty', () => {
    const leading = seat({ state: 'leading', pct: 80 })
    expect(strengthRgb(leading, pal)).not.toEqual([255, 0, 0])
    expect(seatPaint(leading, st(), 'certainty', pal, true).rgb).toEqual(strengthRgb(leading, pal))
  })
  it('the chip reads Swing, not Trust, while the id stays trust', () => {
    expect(COLOURS.map((c) => c.label)).toEqual(['Leader', 'Swing', 'Changing hands', 'Labor v Coalition'])
    expect(COLOURS[1]!.colour).toBe('trust')
  })
  it('certainty keeps the leader colour and adds the band', () => {
    expect(seatPaint(seat({ pct: 10 }), st(), 'certainty', pal, true)).toEqual({ rgb: [255, 0, 0], band: 0, lit: false, hatch: false })
  })
  it('trust fades the cell colour towards the paper by share counted', () => {
    // margin 20 -> row 1, swing +5 -> column 2
    const c = rgbOf(TRUST_PALETTE[1]![2]!)
    expect(seatPaint(seat({ pct: 80 }), st(), 'trust', pal, true).rgb).toEqual(c)
    // the paper is black here, so 10% of the colour is left (alpha is 0.1 + 0.9 * SWING_MIN_PCT / 75 at the threshold)
    const a = trustAlpha(SWING_MIN_PCT)
    expect(seatPaint(seat({ pct: SWING_MIN_PCT }), st(), 'trust', pal, true).rgb[0]).toBe(Math.round(c[0]! * a))
  })
  it('trust hatches a seat below the swing threshold instead of colouring its swing', () => {
    const early = seatPaint(seat({ pct: SWING_MIN_PCT - 0.1 }), st(), 'trust', pal, true)
    expect(early.hatch).toBe(true)
    expect(early.rgb).not.toEqual(rgbOf(TRUST_PALETTE[1]![2]!))
    expect(seatPaint(seat({ pct: SWING_MIN_PCT }), st(), 'trust', pal, true).hatch).toBe(false)
    // no 2CP yet is still just too early; a changed pairing is not, it stays grey
    expect(seatPaint(seat({ pct: 5, tcp: null }), st(), 'trust', pal, true).hatch).toBe(true)
    const changed = seatPaint(seat({ pct: 5, tcp: { a: 'ALP', b: 'GRN', pctA: 60 } }), st(), 'trust', pal, true)
    expect(changed.hatch).toBe(false)
    expect(changed.rgb).not.toEqual(early.rgb)
    // outside the pick the hatch goes with the colour
    expect(seatPaint(seat({ pct: 5 }), st(), 'trust', pal, false).hatch).toBe(false)
    // other colours never hatch
    expect(seatPaint(seat({ pct: 5 }), st(), 'leader', pal, true).hatch).toBe(false)
  })
  it('trust is grey with no margin or swing, and the no-result colour with no leader', () => {
    // VE-293: very pale paper, not mid grey, so it cannot read as the "no change" swatch (light paper, as on screen).
    const light = readPalette((n) => ({ '--party-alp': '#ff0000', '--map-tint-base': '#ffffff', '--map-tint-amount': '0.5', '--map-no-result': '#eeeeee', '--map-paper': '#f6f4ef' })[n] ?? '')
    const na = seatPaint(seat({ pct: 80, tcp: null }), st(), 'trust', light, true).rgb
    expect(na).toEqual(trustNaRgb(light))
    expect(Math.min(...na)).toBeGreaterThan(225)
    expect(na).not.toEqual([...light.paper])
    // Paler than the flat-swing middle swatch, which is a mid neutral.
    expect(Math.min(...na)).toBeGreaterThan(Math.max(...rgbOf(TRUST_PALETTE[1]![1]!)))
    expect(seatPaint(seat({ leader: null, tcp: null, state: 'none' }), st(), 'trust', pal, true).rgb).toEqual([238, 238, 238])
  })
  it('dims whatever the colour is when the seat is out of focus', () => {
    const lit = seatPaint(seat(), st(), 'trust', pal, true).rgb
    const dim = seatPaint(seat(), st(), 'trust', pal, false).rgb
    expect(dim).not.toEqual(lit)
  })
})

describe('the pick: fade and desaturate (ADR 0023)', () => {
  const spread = (c: readonly number[]) => Math.max(...c) - Math.min(...c)
  it('seats outside the pick lose most of their colour and move towards the paper', () => {
    const lit = seatPaint(seat(), st(), 'leader', pal, true, true)
    const out = seatPaint(seat(), st(), 'leader', pal, false, true)
    expect(spread(out.rgb)).toBeLessThan(spread(lit.rgb) / 4)
    // The paper is black in this palette, so fading darkens.
    expect(out.rgb[0]).toBeLessThan(lit.rgb[0])
  })
  it('a picked seat keeps its colour and is marked for the outline; nothing else is', () => {
    const base = seatPaint(seat(), st(), 'leader', pal, true)
    expect(base.lit).toBe(false)
    const lit = seatPaint(seat(), st(), 'leader', pal, true, true)
    expect(lit.rgb).toEqual(base.rgb)
    expect(lit.lit).toBe(true)
    expect(seatPaint(seat(), st(), 'leader', pal, false, true).lit).toBe(false)
  })
  it('without a pick in play an out-of-focus seat is still faded (the older call), but never outlined', () => {
    const out = seatPaint(seat(), st(), 'leader', pal, false)
    expect(out.lit).toBe(false)
    expect(spread(out.rgb)).toBeLessThan(spread(seatPaint(seat(), st(), 'leader', pal, true).rgb))
  })
})

describe('the faded band (VE-93): every faded seat sits near the paper', () => {
  const lumaOf = (c: readonly number[]) => 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!
  const themes = {
    light: { '--party-alp': '#e0343b', '--party-lib': '#1f5fbf', '--party-nat': '#0a4a4a', '--party-grn': '#65c957', '--party-onp': '#f28e1c', '--party-ind': '#0a8a96', '--party-oth': '#a0a0a0', '--map-paper': '#f6f4ef', '--map-tint-base': '#ffffff', '--map-tint-amount': '0.6' },
  } as Record<string, Record<string, string>>
  // Band, in luminance (0 to 255) from the paper: a faded seat is visible against it (at least 3) but never more than 40 away,
  // and a strong fill sits no more than 25 further from the paper than its pale twin, so the shape reads without shouting.
  const BAND = [3, 40] as const
  const MAX_STRONG_EXTRA = 25
  for (const [name, tokens] of Object.entries(themes)) {
    const p = readPalette((n) => tokens[n] ?? '')
    const dist = (rgb: readonly number[]) => Math.abs(lumaOf(rgb) - lumaOf(p.paper))
    for (const party of Object.keys(p.party)) {
      it(`${name} theme, ${party}: strong and pale fade into the band`, () => {
        const mk = (state: 'firm' | 'leading') => seatPaint(seat({ leader: party as never, state }), st(), 'leader', p, false, true).rgb
        const strong = dist(mk('firm'))
        const pale = dist(mk('leading'))
        expect(strong).toBeGreaterThanOrEqual(BAND[0])
        expect(strong).toBeLessThanOrEqual(BAND[1])
        expect(pale).toBeGreaterThanOrEqual(BAND[0])
        expect(pale).toBeLessThanOrEqual(BAND[1])
        expect(strong - pale).toBeLessThanOrEqual(MAX_STRONG_EXTRA)
      })
    }
  }
})

describe('seatPaint under Changing hands (VE-326: change only, three states)', () => {
  // Dark paper (the test palette above: paper black) and the light civic paper, so the rules hold on either ground.
  const light = readPalette((n) => ({ '--map-paper': '#f6f4ef', '--map-no-result': '#d0d4d9' })[n] ?? '')
  const papers = [['dark', pal], ['light', light]] as const
  const changed = seat({ leader: 'LIB', base: 'ALP', state: 'firm', changing: true })
  const ahead = seat({ leader: 'LIB', base: 'ALP', state: 'leading', pct: 27, changing: true })
  const held = seat({ leader: 'ALP', base: 'ALP', state: 'firm', changing: false })
  for (const [name, p] of papers) {
    describe(`on ${name} paper`, () => {
      it('changed hands: solid new-party colour, lifted (gain), no dash', () => {
        const c = seatPaint(changed, st(), 'gains', p, true)
        expect(c.rgb).toEqual(p.party.LIB)
        expect(c.gain).toBe(true)
        expect(c.dash).toBeUndefined()
      })
      it('a Likely lead counts as changed (Simon, 1 Dec; gainShown): solid with the dark edge, like a firm one', () => {
        const c = seatPaint(seat({ leader: 'ALP', base: 'LIB', state: 'leading', pct: 30, changing: true, likely: true }), st(), 'gains', p, true)
        expect(c.gain).toBe(true)
        expect(c.dash).toBeUndefined()
      })
      it('another party ahead, not settled: pale tint of the leader with a dashed edge in the holder colour, not lifted', () => {
        const c = seatPaint(ahead, st(), 'gains', p, true)
        expect(c.rgb).toEqual(gainsTintRgb('LIB', p))
        expect(c.dash).toBe('ALP')
        expect(c.gain).toBeUndefined()
      })
      it('holding: the neutral grey, not the holder tint, no dash and no stripes', () => {
        const c = seatPaint(held, st(), 'gains', p, true)
        expect(c.rgb).toEqual(p.noResult)
        expect(c.rgb).not.toEqual(gainsTintRgb('ALP', p))
        expect(c.dash).toBeUndefined()
        expect(c.gain).toBeUndefined()
        expect(c.empty).toBeUndefined()
        expect(c.lit).toBe(false)
      })
      it('no figures: the striped pale fill, distinct from the holding grey', () => {
        const c = seatPaint(seat({ leader: null, state: 'none', tcp: null }), st(), 'gains', p, true)
        expect(c.empty).toBe(true)
        expect(c.rgb).not.toEqual(p.noResult)
      })
      it('a tapped party keeps its own changed and ahead seats; every other seat drops to grey', () => {
        expect(seatPaint(changed, st(), 'gains', p, true, false, 'LIB').gain).toBe(true)
        expect(seatPaint(ahead, st(), 'gains', p, true, false, 'LIB').dash).toBe('ALP')
        for (const s of [changed, ahead]) {
          const c = seatPaint(s, st(), 'gains', p, true, false, 'GRN')
          expect(c.rgb).toEqual(p.noResult)
          expect(c.gain).toBeUndefined()
          expect(c.dash).toBeUndefined()
        }
      })
    })
  }
  it('a dark-paper no-figures seat is the no-result grey faded towards the paper (VE-254)', () => {
    expect(seatPaint(seat({ leader: null, state: 'none', tcp: null }), st(), 'gains', pal, true).rgb).toEqual([71, 71, 71])
  })
  it('a seat outside a tally pick fades as everywhere else and is neither lifted nor dashed', () => {
    expect(seatPaint(changed, st(), 'gains', pal, false, true).gain).toBeUndefined()
    expect(seatPaint(ahead, st(), 'gains', pal, false, true).dash).toBeUndefined()
  })
  it('the pair may be the wrong two (VE-224): ahead, never changed', () => {
    const c = seatPaint(seat({ leader: 'LIB', base: 'ALP', state: 'firm', changing: true, pairDoubt: true }), st(), 'gains', pal, true)
    expect(c.gain).toBeUndefined()
    expect(c.dash).toBe('ALP')
  })
})

describe('Gains tints say who holds a seat (VE-168, FB-189)', () => {
  // The real civic palette, not the test one above: paper #f6f4ef, no-result #d0d4d9, Liberal #1f5fbf, Nationals #0a4a4a.
  const real = readPalette(
    (n) => ({ '--party-alp': '#e0343b', '--party-lib': '#1f5fbf', '--party-nat': '#0a4a4a', '--map-paper': '#f6f4ef', '--map-no-result': '#d0d4d9', '--map-tint-base': '#ffffff', '--map-tint-amount': '0.6' })[n] ?? '',
  )
  type V3 = [number, number, number]
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lab = ([r, g, b]: V3): V3 => {
    const [R, G, B] = [lin(r), lin(g), lin(b)]
    const xyz = [(0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, 0.2126 * R + 0.7152 * G + 0.0722 * B, (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883]
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116)
    const [fx, fy, fz] = xyz.map(f) as V3
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
  }
  /** CIE76 Delta E, the measure the review quoted (Liberal v Nationals "10"). */
  const dE = (a: V3, b: V3) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]!) as V3)
  /** Machado et al. 2009 deuteranopia (severity 1.0), applied in linear RGB. */
  const deut = ([r, g, b]: V3): V3 => {
    const l = [lin(r), lin(g), lin(b)]
    const m = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]]
    const enc = (c: number) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)))
    return m.map((row) => enc(row[0]! * l[0]! + row[1]! * l[1]! + row[2]! * l[2]!)) as V3
  }
  const lib = gainsTintRgb('LIB', real)
  const nat = gainsTintRgb('NAT', real)
  const none = real.noResult

  it('keeps Liberal and Nationals at least 15 apart, and each at least 12 from the no-result grey', () => {
    expect(dE(lib, nat)).toBeGreaterThanOrEqual(15)
    expect(dE(lib, none)).toBeGreaterThanOrEqual(12)
    expect(dE(nat, none)).toBeGreaterThanOrEqual(12)
  })
  it('keeps Liberal and Nationals apart under deuteranopia too (16.1 measured; 9.8 at 0.2)', () => {
    expect(dE(deut(lib), deut(nat))).toBeGreaterThanOrEqual(15)
  })
  it('stays well behind a changed seat: the tint is no stronger than half the party colour', () => {
    expect(GAINS_KEEP).toBeLessThanOrEqual(0.5)
  })
})

describe('Counted scale at Final (VE-170, review finding 7)', () => {
  const turnouts = [81.2, 82.4, 83.5, 84.1, 85.7, 86.0, 87.3, 88.6, 89.9]

  it('keeps the 25, 50 and 75 steps before Final', () => {
    const s = countedScale(turnouts, false)
    expect(s.cuts).toEqual([25, 50, 75])
    expect(s.labels).toEqual(['Under 25%', '25 to 50%', '50 to 75%', '75% or more'])
  })
  it('spreads four whole-number steps of about equal width from the lowest seat to the highest', () => {
    const s = countedScale(turnouts, true)
    // Whole percentages 81 to 90 (10 values): edges at 84, 86, 89 (rounded quarters of the span).
    expect(s.labels).toEqual(['81 to 83%', '84 to 85%', '86 to 88%', '89 to 90%'])
    // Cut half a point below each whole edge, so a seat sorts by the same number its hex prints.
    expect(s.cuts).toEqual([83.5, 85.5, 88.5])
  })
  it('sorts a seat by the figure printed on its hex', () => {
    const s = countedScale(turnouts, true)
    expect(turnouts.map((p) => countedStep(p, s.cuts))).toEqual([0, 0, 1, 1, 2, 2, 2, 3, 3])
    // 83.5 prints as 84, so it is in the 84 to 85 step.
  })
  it('leaves out a seat with no figures, so one patched seat cannot stretch the range', () => {
    const s = countedScale([0, 0.2, ...turnouts], true)
    expect(s.labels[0]).toBe('81 to 83%')
    expect(s.labels[3]).toBe('89 to 90%')
  })
  it('never makes an empty or repeated step when every seat has the same figure', () => {
    const s = countedScale([86.2, 86.4, 85.8], true)
    expect(s.cuts[0]).toBeLessThan(s.cuts[1])
    expect(s.cuts[1]).toBeLessThan(s.cuts[2])
    expect(s.labels[0]).toBe('86%')
    expect(s.labels.every((l) => l !== '' && !l.includes('NaN') && !l.includes('Infinity'))).toBe(true)
  })
  it('falls back to the night scale with nothing to spread', () => {
    expect(countedScale([], true).cuts).toEqual([25, 50, 75])
    expect(countedScale([0, null, undefined], true).cuts).toEqual([25, 50, 75])
  })
  it('counts add up: every seat with a figure lands in exactly one step', () => {
    const s = countedScale(turnouts, true)
    const tally = [0, 0, 0, 0]
    for (const p of turnouts) tally[countedStep(p, s.cuts)!]!++
    expect(tally.reduce((a, b) => a + b, 0)).toBe(turnouts.length)
    expect(tally).toEqual([2, 2, 3, 2])
  })
  it('colours by the scale it is given, and by the night scale by default', () => {
    const s = countedScale(turnouts, true)
    expect(countedRgb(84, pal, s.cuts)).toEqual(countedRgb(40, pal))
    expect(countedRgb(84, pal)).toEqual(countedRgb(80, pal))
  })
})

// VE-261 (F3): the Swing colour is a Labor v Coalition measure, as the Swing lens already treats it (derive/arrows.ts).
describe('swing colour covers Labor v Liberal or Nationals only', () => {
  const grey = seatPaint(seat({ tcp: null, pct: 75 }), st(), 'trust', pal, true).rgb
  it('a Labor v Greens seat past the swing threshold, swinging away from Labor, is the "other contest" grey, not Liberal blue', () => {
    const lvg = seat({ pct: 75, tcp: { a: 'ALP', b: 'GRN', pctA: 55 } })
    const base = st({ base_tcp_party_a: 'ALP', base_tcp_party_b: 'GRN', base_tcp_pct_a: 60 })
    const p = seatPaint(lvg, base, 'trust', pal, true)
    expect(p.rgb).toEqual(grey)
    expect(p.hatch).toBe(false)
    // The unit under test would otherwise paint it from the palette: prove the grey differs from that cell.
    expect(grey).not.toEqual(seatPaint(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 55 } }), st({ base_tcp_pct_a: 60 }), 'trust', pal, true).rgb)
  })
  it('a Labor v Greens seat still counting is grey, not hatched "too early"', () => {
    const p = seatPaint(seat({ pct: 10, tcp: { a: 'ALP', b: 'GRN', pctA: 55 } }), st({ base_tcp_party_b: 'GRN' }), 'trust', pal, true)
    expect(p.hatch).toBe(false)
  })
  it('Labor v Liberal and Labor v Nationals seats keep their swing colour', () => {
    for (const b of ['LIB', 'NAT'] as const) {
      const p = seatPaint(seat({ pct: 75, tcp: { a: 'ALP', b, pctA: 55 } }), st({ base_tcp_party_b: b, base_tcp_pct_a: 60 }), 'trust', pal, true)
      const cell = trustCell(-5, 55)!
      expect(p.rgb).not.toEqual(grey)
      expect(p.rgb).toEqual(seatPaint(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 55 } }), st({ base_tcp_pct_a: 60 }), 'trust', pal, true).rgb)
      expect(cell).not.toBeNull()
    }
  })
})

describe('Labor v Coalition colour (VE-297)', () => {
  const lvc = (s: Seat | undefined) => seatPaint(s, st(), 'lvc', pal, true)
  const fadeTo = (c: number[], a: number) => [0, 1, 2].map((i) => Math.round(pal.paper[i]! + (c[i]! - pal.paper[i]!) * a))
  it('cuts the lead at 2, 6, 12 and 20 points of margin', () => {
    expect(lvcStep(1.9)).toBe(0)
    expect(lvcStep(2)).toBe(1)
    expect(lvcStep(5.9)).toBe(1)
    expect(lvcStep(6)).toBe(2)
    expect(lvcStep(12)).toBe(3)
    expect(lvcStep(20)).toBe(4)
    expect(lvcStep(40)).toBe(4)
  })
  it('paints Labor ahead in the Labor red ramp, darker with the margin', () => {
    const tight = lvc(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 50.5 } })).rgb
    const safe = lvc(seat({ tcp: { a: 'ALP', b: 'LIB', pctA: 60 } })).rgb
    expect(tight).toEqual(fadeTo(pal.party.ALP, LVC_ALPHA[0]!))
    expect(safe).toEqual(fadeTo(pal.party.ALP, LVC_ALPHA[4]!))
  })
  it('paints the Coalition ahead in the Liberal blue, whichever way round the pair is listed and for the Nationals too', () => {
    const want = fadeTo(pal.party.LIB, LVC_ALPHA[4]!)
    expect(lvc(seat({ leader: 'LIB', tcp: { a: 'LIB', b: 'ALP', pctA: 60 } })).rgb).toEqual(want)
    expect(lvc(seat({ leader: 'LIB', tcp: { a: 'ALP', b: 'LIB', pctA: 40 } })).rgb).toEqual(want)
    expect(lvc(seat({ leader: 'NAT', tcp: { a: 'ALP', b: 'NAT', pctA: 40 } })).rgb).toEqual(want)
  })
  it('follows the VEC winner on a declared seat whose last count has the loser a hair ahead', () => {
    const won = seat({ leader: 'ALP', state: 'won', tcp: { a: 'LIB', b: 'ALP', pctA: 50.12 } })
    expect(lvc(won).rgb).toEqual(fadeTo(pal.party.ALP, LVC_ALPHA[0]!))
  })
  it('gives every other pair the pale not-Labor-v-Coalition fill, and a seat with no two-candidate figures the stripes', () => {
    expect(lvc(seat({ leader: 'GRN', tcp: { a: 'ALP', b: 'GRN', pctA: 45 } })).rgb).toEqual(trustNaRgb(pal))
    expect(lvc(seat({ leader: 'LIB', tcp: { a: 'LIB', b: 'IND' as never, pctA: 55 } })).rgb).toEqual(trustNaRgb(pal))
    const none = lvc(seat({ tcp: null }))
    expect(none.empty).toBe(true)
    expect(lvc(seat({ leader: null, tcp: null })).empty).toBe(true)
    expect(lvc(seat()).empty).toBeUndefined()
  })
  it('does not draw a pair that may be the wrong two as a certain Labor v Coalition seat', () => {
    const doubt = seat({ leader: 'ALP', tcp: { a: 'ALP', b: 'LIB', pctA: 55 }, fp: [{ party: 'ALP', pct: 30 }, { party: 'LIB', pct: 20 }, { party: 'GRN', pct: 28 }] } as Partial<Seat>)
    expect(lvc(doubt).rgb).toEqual(trustNaRgb(pal))
  })
  it('fades a seat outside the pick like every other colour', () => {
    const out = seatPaint(seat(), st(), 'lvc', pal, false)
    expect(out.rgb).not.toEqual(lvc(seat()).rgb)
  })
})

// ADR 0042 (VE-351): a seat whose VEC pair leaves out the first-preference leader has no party leader and one neutral fill.
describe('wrong-pair seats are in doubt in every colour', () => {
  const wrong = seat({ leader: null, state: 'none', wrongPair: true, fpLeader: 'ONP', tcp: { a: 'LIB', b: 'ALP', pctA: 60 }, pct: 60 })
  it('uses the in-doubt grey, never stripes (no figures yet) and never a party colour', () => {
    for (const c of ['leader', 'gains', 'trust', 'lvc', 'certainty'] as const) {
      const p = seatPaint(wrong, st(), c, pal, true)
      expect(p.rgb).toEqual(inDoubtRgb(pal))
      expect(p.empty).toBeUndefined()
      expect(p.gain).toBeUndefined()
      expect(p.dash).toBeUndefined()
    }
  })
  it('is paler than the plain no-result grey and differs from no figures', () => {
    expect(inDoubtRgb(pal)).not.toEqual(pal.noResult)
    expect(seatPaint(seat({ leader: null, state: 'none', tcp: null }), st(), 'leader', pal, true).empty).toBe(true)
  })
  it('is not a gain for anyone, tapped party or not', () => {
    expect(seatPaint(wrong, st({ base_winner_party: 'LIB' }), 'gains', pal, true, false, 'ONP').gain).toBeUndefined()
  })
})

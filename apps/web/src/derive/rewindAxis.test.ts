import { describe, expect, it } from 'vitest'
import { chooseAxisTicks, endLabel, type AxisBox } from './rewindAxis'

// Melbourne is UTC+11 across the election weekend. Sat 28 Nov 2026 is a Saturday.
const mel = (day: number, h: number, m = 0, month = 10): number => Date.UTC(2026, month, day, h - 11, m)
const MIN = 60_000

/** Ticks every `step` minutes from `from` to `to`, skipping any in a pause [pauseFrom, pauseTo). */
function run(from: number, to: number, step = 5, pause?: [number, number]): number[] {
  const out: number[] = []
  for (let t = from; t <= to; t += step * MIN) if (!pause || t < pause[0] || t >= pause[1]) out.push(t)
  return out
}
const wide: AxisBox = { width: 420, leftEnd: 42, rightEnd: 26, gap: 14 }
const phone: AxisBox = { width: 250, leftEnd: 42, rightEnd: 26, gap: 8 }
const labels = (t: number[], a: AxisBox, short = false) => chooseAxisTicks(t, a, short).map((x) => x.label)

describe('chooseAxisTicks', () => {
  it('6 h on the night: plain hours, nothing but the clock', () => {
    const l = labels(run(mel(28, 18, 3), mel(28, 23, 59)), wide)
    expect(l.length).toBeGreaterThanOrEqual(3)
    for (const x of l) expect(x).toMatch(/^\d{1,2} [ap]m$/)
  })

  it('22 h overnight: marks the day change and never leaves a long unlabelled stretch', () => {
    const t = run(mel(28, 18, 3), mel(29, 16, 26), 5, [mel(29, 4, 1), mel(29, 9, 0)])
    const out = chooseAxisTicks(t, wide, false)
    expect(out.map((o) => o.label)).toContain('Sun')
    // The slider steps by tick index, so "unlabelled stretch" is a share of the track between marks (ends included).
    const xs = [0, ...out.map((o) => o.at), 1]
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeLessThan(0.45)
  })

  it('places the day label at the first tick of the day when the pause covers midnight', () => {
    const t = [mel(28, 22), mel(28, 23), mel(29, 9), mel(29, 10), mel(29, 11), mel(29, 12)]
    const out = chooseAxisTicks(t, { ...wide, width: 600 }, false)
    expect(out.find((o) => o.label === 'Sun')?.at).toBeCloseTo(2 / 5)
  })

  it('3 days: day boundaries are the backbone, with noon between when there is room', () => {
    const l = labels(run(mel(28, 18), mel(1, 12, 0, 11), 30), { ...wide, width: 700 })
    expect(l).toEqual(expect.arrayContaining(['Sun', 'Mon']))
    expect(l.length).toBeGreaterThan(3)
  })

  it('2 weeks: day labels carry the date, every day is not forced', () => {
    const t = run(mel(28, 18), mel(12, 12, 0, 11), 60)
    const out = chooseAxisTicks(t, wide, false)
    expect(out.length).toBeGreaterThanOrEqual(3)
    for (const o of out) expect(o.label).toMatch(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2}( Nov| Dec)?$/)
  })

  it('keeps every label clear of its neighbours and the end labels at 390 px', () => {
    const t = run(mel(28, 18, 3), mel(29, 16, 26), 5, [mel(29, 4, 1), mel(29, 9, 0)])
    const out = chooseAxisTicks(t, phone, true)
    expect(out.length).toBeGreaterThanOrEqual(2)
    const box = out.map((o) => ({ l: 8 + (phone.width - 16) * o.at - o.w / 2, r: 8 + (phone.width - 16) * o.at + o.w / 2 }))
    expect(box[0]!.l).toBeGreaterThanOrEqual(phone.leftEnd + phone.gap)
    expect(box.at(-1)!.r).toBeLessThanOrEqual(phone.width - phone.rightEnd - phone.gap)
    for (let i = 1; i < box.length; i++) expect(box[i]!.l - box[i - 1]!.r).toBeGreaterThanOrEqual(phone.gap)
  })

  it('short labels drop the space', () => {
    for (const x of labels(run(mel(28, 18, 3), mel(28, 23, 59)), wide, true)) expect(x).toMatch(/^\d{1,2}[ap]m$/)
  })

  it('too few ticks gives no marks', () => {
    expect(chooseAxisTicks([mel(28, 18)], wide, false)).toEqual([])
  })
})

describe('endLabel', () => {
  it('says Now while counting', () => expect(endLabel('live', mel(29, 16, 26))).toBe('Now'))
  it('says Now when paused too', () => expect(endLabel('paused', mel(29, 16, 26))).toBe('Now'))
  it('says Final with the day once the count is final', () => expect(endLabel('final', mel(4, 17, 10, 11))).toBe('Final · Fri 4 Dec'))
})

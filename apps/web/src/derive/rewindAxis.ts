import type { BaseState } from '../state/timeState'

/**
 * Time labels for the Rewind axis (VE-339). The slider steps through ticks evenly, so a mark sits where its first tick
 * is, not at its share of the clock time; an overnight pause with no files therefore takes no room on the track, and a
 * day label lands on the first tick of the new day. Which marks show is decided by priority and room: day starts first,
 * then noon, then 6, 3, 2 and 1 hourly marks, each accepted only if it keeps `gap` px clear of everything already
 * chosen and of the end labels. A night of 6 hours gets every hour that fits; a count that runs for days gets days.
 */
export interface AxisBox {
  /** Track width in px. */
  width: number
  /** Room the left end label ("6:03 pm") takes from the left edge, and the right one ("Now", "Final · Fri 4 Dec") from the right edge. */
  leftEnd: number
  rightEnd: number
  /** Least clear space between any two labels, end labels included. */
  gap: number
}

export interface AxisTick {
  /** Position along the track as a share (0..1) of the tick steps. */
  at: number
  label: string
  /** Label width in px, as used for the room test. */
  w: number
}

const HOUR_MS = 3600_000
const DAY_MS = 24 * HOUR_MS
/** An hour mark is only honest if a tick lands this soon after the hour; a pause pushes it later and the mark is dropped. */
const NEAR_MS = 30 * 60_000
/** The slider thumb's half width: the track's first and last tick sit this far in from its edges (app.css). */
const INSET = 8
const TZ = 'Australia/Melbourne'
const ODD_SPACES = new RegExp(`[${String.fromCharCode(0x202f, 0xa0)}]`, 'g')

const hour12 = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', hour12: true })
const parts = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hourCycle: 'h23', hour: 'numeric', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

interface Local {
  day: string
  hour: number
  weekday: string
  date: string
  month: string
}
const local = (ms: number): Local => {
  const p: Record<string, string> = {}
  for (const x of parts.formatToParts(ms)) p[x.type] = x.value
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, weekday: p.weekday!, date: p.day!, month: p.month! }
}

const textW = (s: string): number => s.length * 6 + 2

/** "Final · Fri 4 Dec" once the count is final, else "Now" (paused is still the latest tick). */
export function endLabel(base: BaseState, finalAt: number): string {
  if (base !== 'final') return 'Now'
  const l = local(finalAt)
  return `Final · ${l.weekday} ${l.date} ${l.month}`
}

interface Cand {
  i: number
  prio: number
  label: string
}

export function chooseAxisTicks(times: readonly number[], axis: AxisBox, short: boolean): AxisTick[] {
  const n = times.length - 1
  if (n <= 0 || times[0] === undefined) return []
  const span = times[n]! - times[0]
  const days = span / DAY_MS
  const hourGrid = days <= 1.5 ? 1 : days <= 4 ? 6 : 0 // hours between candidate marks, 0 = days only
  const dated = days > 3 // weekday alone repeats within a week, so a long count carries the date
  const cands: Cand[] = []
  let prev = local(times[0])
  for (let i = 1; i <= n; i++) {
    const t = times[i]!
    const cur = local(t)
    if (cur.day !== prev.day) {
      // Monday carries a long count's week; other days drop back so they only show where there is room.
      const prio = days > 7 && cur.weekday !== 'Mon' ? 90 : 100
      cands.push({ i, prio, label: dated ? `${cur.weekday} ${cur.date} ${cur.month}` : cur.weekday })
    } else if (hourGrid > 0 && Math.floor(t / HOUR_MS) !== Math.floor(times[i - 1]! / HOUR_MS) && t - Math.floor(t / HOUR_MS) * HOUR_MS <= NEAR_MS) {
      const h = cur.hour
      if (h % hourGrid === 0 || hourGrid === 1) {
        const text = hour12.format(Math.floor(t / HOUR_MS) * HOUR_MS).replace(ODD_SPACES, ' ').toLowerCase()
        const prio = h === 12 ? 80 : h % 6 === 0 ? 60 : h % 3 === 0 ? 50 : h % 2 === 0 ? 40 : 30
        const plain = short ? text.replace(' ', '') : text
        cands.push({ i, prio, label: h === 12 && days > 1.5 ? `${cur.weekday} ${plain}` : plain })
      }
    }
    prev = cur
  }
  const lo = axis.leftEnd + axis.gap
  const hi = axis.width - axis.rightEnd - axis.gap
  const x = (i: number) => INSET + (axis.width - 2 * INSET) * (i / n)
  const chosen: { i: number; label: string; w: number }[] = []
  for (const c of [...cands].sort((a, b) => b.prio - a.prio || a.i - b.i)) {
    const w = textW(c.label)
    const cx = x(c.i)
    if (cx - w / 2 < lo || cx + w / 2 > hi) continue
    if (chosen.some((o) => Math.abs(x(o.i) - cx) < (o.w + w) / 2 + axis.gap)) continue
    chosen.push({ i: c.i, label: c.label, w })
  }
  return chosen.sort((a, b) => a.i - b.i).map((o) => ({ at: o.i / n, label: o.label, w: o.w }))
}

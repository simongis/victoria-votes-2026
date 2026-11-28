import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { getMotion } from '../../state/motion'
import { camOfFrame, clampCam, frameOfCam, worldOfFrame, zoomAbout, type Cam, type Frame } from '../map/camera'
import { attachPanZoom } from '../map/gestures'
import { loadTier, tierFor, type Tier } from '../map/tiers'

/** The three outline tiers' ticks, coarse to fine (map/tiers.ts). */
const TIER_TICKS = [100, 25, 5] as const

interface Opts {
  /** The element the gestures listen on (the lens's stage, which stays mounted across Map and Hex). */
  stage: RefObject<HTMLElement | null>
  /** The SVG whose box the frame fills; read fresh, as a lens remounts its SVG when its view changes. */
  svg: () => SVGSVGElement | null
  /** The whole frame (the lens's viewBox), or null when this view does not zoom (Hex, a chart, still loading). */
  base: Frame | null
  /** Metres per viewBox unit (the tier's tick), so the zoom holds when a finer outline tier arrives. */
  unit?: number
  /**
   * A lens that moves its own viewBox (Similar frames the picked seat and its five) owns the frame: the zoom reads the
   * frame on show and hands each new one back, instead of keeping its own.
   */
  own?: { current: () => Frame; apply: (f: Frame) => void }
}

export interface StageZoom {
  /** How far in from the whole frame (1 at rest), for marks drawn in screen pixels. */
  k: number
  /** Metres per CSS pixel on show (for the outline tier), or null at rest. */
  res: number | null
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
}

/** Controls a gesture starts on keep their own clicks. */
const SKIP = 'button, a, input, select, textarea, label, .map-zoom'
const GLIDE_MS = 220

interface Live {
  svg: () => SVGSVGElement | null
  base: Frame | null
  unit: number
  own: Opts['own']
}
const sizeOf = (l: Live): { w: number; h: number } => {
  const r = l.svg()?.getBoundingClientRect()
  return { w: r?.width ?? 0, h: r?.height ?? 0 }
}
/** The camera on show: the one kept here, the owning lens's frame, or the whole frame at rest. */
function camNow(l: Live, kept: Cam | null): Cam | null {
  const { w, h } = sizeOf(l)
  if (!l.base || w <= 0 || h <= 0) return null
  if (l.own) return camOfFrame(l.own.current(), w, h, l.unit)
  return kept ?? camOfFrame(l.base, w, h, l.unit)
}

/**
 * VE-327: the More ways maps zoom and pan as the main map does. The gestures are the main map's (map/gestures.ts) and so is
 * the camera maths (map/camera.ts: zoom about the cursor, the same MAX_ZOOM, the view kept over the state); only the output
 * differs, a viewBox here instead of a matrix. Strokes are already non-scaling; marks sized in screen pixels divide by `k`.
 */
export function useStageZoom({ stage, svg, base, unit = 1, own }: Opts): StageZoom {
  // The camera in metres (unit-scaled), or null at rest so the lens's own viewBox shows untouched.
  const camRef = useRef<Cam | null>(null)
  const [view, setView] = useState<{ k: number; res: number | null }>({ k: 1, res: null })
  const live = useRef<Live>({ svg, base, unit, own })
  const raf = useRef(0)
  const glide = useRef(0)
  const on = base !== null
  // The latest props for the listeners, before any other effect reads them.
  useLayoutEffect(() => {
    live.current = { svg, base, unit, own }
  })

  // Paint the frame for the camera now, and publish k and res once a frame.
  const paint = useCallback(() => {
    const l = live.current
    const { w, h } = sizeOf(l)
    if (!l.base || w <= 0 || h <= 0) return
    const b = l.base
    const c = camRef.current
    const f: Frame = c ? frameOfCam(c, w, h, l.unit) : b
    if (l.own) l.own.apply(f)
    else l.svg()?.setAttribute('viewBox', f.join(' '))
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const atRest = camOfFrame(b, w, h, l.unit).res
      const now = c ? c.res : l.own ? camOfFrame(l.own.current(), w, h, l.unit).res : atRest
      const res = c ? c.res : null
      setView((v) => (Math.abs(v.k - atRest / now) < 1e-3 && v.res === res ? v : { k: atRest / now, res }))
    })
  }, [])
  const set = useCallback((next: Cam | null) => {
    const l = live.current
    const { w, h } = sizeOf(l)
    if (!l.base || !next || w <= 0 || h <= 0) {
      camRef.current = null
      paint()
      return
    }
    const c = clampCam(next, worldOfFrame(l.base, l.unit), w, h)
    // Back out to the whole frame: rest again, so the lens's own framing (padding, alignment) shows exactly.
    camRef.current = c.res >= camOfFrame(l.base, w, h, l.unit).res * 0.999 ? null : c
    paint()
  }, [paint])
  // The +, - and whole-state buttons glide as the main map's do (220 ms, eased), and jump with reduced motion.
  const goTo = (to: Cam | null) => {
    cancelAnimationFrame(glide.current)
    const l = live.current
    const from = camNow(l, camRef.current)
    const { w, h } = sizeOf(l)
    if (!from || !l.base) return
    const target = to ?? camOfFrame(l.base, w, h, l.unit)
    if (getMotion() === 'reduced' || document.documentElement.dataset['motion'] === 'off') {
      set(to)
      return
    }
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / GLIDE_MS)
      const e = 1 - (1 - t) ** 3
      set({ cx: from.cx + (target.cx - from.cx) * e, cy: from.cy + (target.cy - from.cy) * e, res: from.res * (target.res / from.res) ** e })
      if (t < 1) glide.current = requestAnimationFrame(step)
      else if (to === null) set(null)
    }
    glide.current = requestAnimationFrame(step)
  }

  // The gestures, while this view zooms. The stage takes over touch (CSS: .lens-zoom), as the main map's pane does.
  useEffect(() => {
    const el = stage.current
    if (!el || !on) return
    el.classList.add('lens-zoom')
    const g = attachPanZoom(el, {
      pane: () => live.current.svg() ?? el,
      cam: () => camNow(live.current, camRef.current),
      size: () => sizeOf(live.current),
      skip: (e) => e.target instanceof Element && e.target.closest(SKIP) !== null,
      down: () => cancelAnimationFrame(glide.current),
      move: (next) => set(next),
    })
    // A drag or pinch ends on the stage, and the click that follows is not a tap on a seat. Keyboard clicks (detail 0) pass.
    const noClick = (e: MouseEvent) => {
      if (e.detail > 0 && g.dragged()) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    el.addEventListener('click', noClick, true)
    return () => {
      g.detach()
      el.removeEventListener('click', noClick, true)
      el.classList.remove('lens-zoom', 'is-dragging')
    }
  }, [stage, on, set])

  // Leaving the Map starts it at rest again next time.
  useEffect(() => {
    if (on) return
    cancelAnimationFrame(glide.current)
    camRef.current = null
  }, [on])
  // A remounted SVG (a re-render of the lens) gets the frame on show; a resize keeps the camera and refits the frame.
  useLayoutEffect(() => {
    if (!own && camRef.current) paint()
  })
  useEffect(() => {
    const el = stage.current
    if (!el || !on) return
    // Not for a lens that owns its frame: it refits itself, and a new pick there replaces the camera kept here.
    const ro = new ResizeObserver(() => camRef.current && !live.current.own && paint())
    ro.observe(el)
    return () => ro.disconnect()
  }, [stage, on, paint])
  useEffect(() => () => {
    cancelAnimationFrame(raf.current)
    cancelAnimationFrame(glide.current)
  }, [])

  const zoomBy = (f: number) => {
    const l = live.current
    const c = camNow(l, camRef.current)
    const { w, h } = sizeOf(l)
    if (c) goTo(zoomAbout(c, f, w / 2, h / 2, w, h))
  }
  return { k: on ? view.k : 1, res: on ? view.res : null, zoomIn: () => zoomBy(2), zoomOut: () => zoomBy(0.5), reset: () => goTo(null) }
}

/**
 * The main map's rule for the outlines (VE-218): fetch a finer tier once the zoom shows the difference, never a coarser one
 * again. `res` is metres per CSS pixel on show (null at rest keeps the tier the lens opened on).
 */
export function useFinerTier(tier: Tier | null, setTier: (f: (cur: Tier | null) => Tier | null) => void, res: number | null): void {
  useEffect(() => {
    if (!tier || res === null) return
    const have = TIER_TICKS.indexOf(tier.tick as (typeof TIER_TICKS)[number])
    const want = tierFor(res)
    if (want <= have) return
    // Not cancelled when the zoom moves on: the fetch is shared (loadTier) and a finer tier is never undone.
    loadTier(want).then((t) => setTier((cur) => (cur && TIER_TICKS.indexOf(cur.tick as (typeof TIER_TICKS)[number]) >= want ? cur : t)), () => undefined)
  }, [tier, setTier, res])
}

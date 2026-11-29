import { panBy, wheelFactor, zoomAbout, type Cam } from './camera'

/** Pointer travel (CSS px) under which a press is still a tap. VE-345: 8, as a fingertip wobbles more than 5 px on a real tap. */
export const SLOP = 8

export interface PanZoomHooks {
  /** The element whose box the camera fills (local coordinates are read against it). */
  pane: () => Element
  /** Where the camera's box starts inside the pane's border box (an SVG with CSS padding, VE-345); none by default. */
  offset?: () => { x: number; y: number }
  /**
   * VE-345: touch and pen only. The mouse and the wheel are left alone, so a desktop view that never zoomed stays as it
   * was (its hover cards and clicks), while a phone pinches and drags it.
   */
  touchOnly?: boolean
  cam: () => Cam | null
  size: () => { w: number; h: number }
  /** A press or wheel to leave alone (a button over the map keeps its own click). */
  skip?: (e: Event) => boolean
  /** Every pointer down, before anything else (the host stops a glide). */
  down?: (e: PointerEvent) => void
  /** The first finger or the mouse went down at (x, y) in the pane. */
  press?: (e: PointerEvent, x: number, y: number) => void
  /** A drag, pinch or wheel step asks for this camera; the host clamps and shows it. */
  move: (next: Cam, kind: 'drag' | 'pinch' | 'wheel') => void
  /** The last pointer went up without leaving the tap slop. */
  tap?: (e: PointerEvent) => void
  /** A drag or pinch ended. */
  end?: () => void
}

/**
 * The main map's gestures (VE-74, VE-217), shared with the More ways maps (VE-327): one pointer drags, two pinch, the wheel
 * zooms about the cursor, and a press that stays within the slop is a tap. Returns a function that detaches it all, and
 * `dragged()` says whether the last gesture was a move rather than a tap (so a host can drop the click that follows).
 */
export function attachPanZoom(el: HTMLElement | SVGElement, h: PanZoomHooks): { detach: () => void; dragged: () => boolean } {
  const down = new Map<number, { x: number; y: number }>()
  let travelled = 0
  let pinch: { d: number } | null = null
  const local = (e: { clientX: number; clientY: number }) => {
    const r = h.pane().getBoundingClientRect()
    const o = h.offset?.() ?? { x: 0, y: 0 }
    return { x: e.clientX - r.left - o.x, y: e.clientY - r.top - o.y }
  }
  const dist = () => {
    const [a, b] = [...down.values()]
    return Math.hypot(a!.x - b!.x, a!.y - b!.y)
  }
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && (e.button !== 0 || h.touchOnly)) return
    if (h.skip?.(e)) {
      // A press on a button is not the end of a drag: its click must not be taken for one.
      if (down.size === 0) travelled = 0
      return
    }
    h.down?.(e)
    const p = local(e)
    down.set(e.pointerId, p)
    if (down.size === 1) {
      travelled = 0
      h.press?.(e, p.x, p.y)
    } else {
      // A second finger: it is a pinch, never a tap.
      travelled = Infinity
      pinch = down.size === 2 ? { d: dist() } : null
    }
  }
  const onMove = (e: PointerEvent) => {
    const prev = down.get(e.pointerId)
    const cam = h.cam()
    if (!prev || !cam) return
    const p = local(e)
    down.set(e.pointerId, p)
    if (down.size === 1) {
      travelled += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
      if (travelled <= SLOP) return
      // A drag only counts as a drag once it leaves the tap slop; capture then so it survives leaving the pane.
      if (!el.hasPointerCapture(e.pointerId)) {
        el.setPointerCapture(e.pointerId)
        el.classList.add('is-dragging')
      }
      h.move(panBy(cam, p.x - prev.x, p.y - prev.y), 'drag')
    } else if (down.size === 2 && pinch) {
      const [a, b] = [...down.values()]
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y)
      const mx = (a!.x + b!.x) / 2
      const my = (a!.y + b!.y) / 2
      // The midpoint's own drift pans, the change in spread zooms about the midpoint.
      const others = [...down.entries()].find(([id]) => id !== e.pointerId)![1]
      const pm = { x: (prev.x + others.x) / 2, y: (prev.y + others.y) / 2 }
      const { w, h: hh } = h.size()
      let next = panBy(cam, mx - pm.x, my - pm.y)
      if (pinch.d > 0 && d > 0) next = zoomAbout(next, d / pinch.d, mx, my, w, hh)
      pinch.d = d
      h.move(next, 'pinch')
    }
  }
  const onUp = (e: PointerEvent) => {
    if (!down.has(e.pointerId)) return
    down.delete(e.pointerId)
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    if (down.size < 2) pinch = null
    if (down.size === 0) {
      el.classList.remove('is-dragging')
      if (e.type === 'pointerup' && travelled <= SLOP) h.tap?.(e)
      else h.end?.()
    }
  }
  const onWheel = (e: WheelEvent) => {
    const cam = h.cam()
    if (!cam || h.touchOnly || h.skip?.(e)) return
    e.preventDefault()
    const p = local(e)
    const { w, h: hh } = h.size()
    h.move(zoomAbout(cam, wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey), p.x, p.y, w, hh), 'wheel')
  }
  // The listeners are typed for an HTML or SVG element alike.
  const t = el as HTMLElement
  t.addEventListener('pointerdown', onDown)
  t.addEventListener('pointermove', onMove)
  t.addEventListener('pointerup', onUp)
  t.addEventListener('pointercancel', onUp)
  t.addEventListener('wheel', onWheel, { passive: false })
  return {
    dragged: () => travelled > SLOP,
    detach: () => {
      t.removeEventListener('pointerdown', onDown)
      t.removeEventListener('pointermove', onMove)
      t.removeEventListener('pointerup', onUp)
      t.removeEventListener('pointercancel', onUp)
      t.removeEventListener('wheel', onWheel)
    },
  }
}

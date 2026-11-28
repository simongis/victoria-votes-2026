import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { labelDelay, type HexLabelText } from '../derive/hexLabel'
import { css, usePalette } from '../theme/theme'

/** Where the hexagon sits inside the label's container, in pixels. */
export interface HexAnchor {
  left: number
  right: number
  top: number
  bottom: number
}

const GAP = 6
const EDGE = 4

/**
 * The quick label for a hovered or focused hexagon (VE-107): seat name, then the leader with a party-colour dot, then one
 * figure. Above the hexagon, flipping below near the top edge, and kept inside the stage. It never takes the pointer and is
 * hidden from assistive tech: the hexagon's own aria-label is the screen reader text.
 *
 * VE-120, VE-321: on a pointer hover it shows after SHOW_DELAY_MS (none on keyboard focus). The hosts key it by seat, so
 * moving to another seat hides it at once and waits again.
 *
 * VE-321: `children` replaces the three lines (the seat card).
 */
export function HexLabel({
  text,
  children,
  anchor,
  bounds,
  keyboard,
}: {
  text?: HexLabelText
  children?: ReactNode
  anchor: HexAnchor
  bounds: { width: number; height: number }
  keyboard: boolean
}) {
  const pal = usePalette()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [shown, setShown] = useState(() => labelDelay({ keyboard }) === 0)
  useEffect(() => {
    if (shown) return
    const t = window.setTimeout(() => setShown(true), labelDelay({ keyboard: false }))
    return () => window.clearTimeout(t)
  }, [shown])
  useLayoutEffect(() => {
    const el = ref.current
    if (el) setSize((p) => (p.w === el.offsetWidth && p.h === el.offsetHeight ? p : { w: el.offsetWidth, h: el.offsetHeight }))
  }, [text, children])
  const cx = (anchor.left + anchor.right) / 2
  const left = Math.min(Math.max(cx - size.w / 2, EDGE), Math.max(EDGE, bounds.width - size.w - EDGE))
  const above = anchor.top - GAP - size.h
  const below = anchor.bottom + GAP
  // A tall card near the top flips below; if neither side has room (a big seat on a phone), it keeps inside the stage.
  const top = above >= EDGE ? above : below + size.h <= bounds.height - EDGE ? below : Math.max(EDGE, bounds.height - size.h - EDGE)
  return (
    <div
      ref={ref}
      className={`hexlabel${children ? ' hexlabel--card' : ''}`}
      data-testid="hex-label"
      aria-hidden
      style={{ left, top, visibility: size.w && shown ? 'visible' : 'hidden' }}
    >
      {children ?? (text && (
        <>
          <b className="hexlabel__name">{text.name}</b>
          <span className="hexlabel__lead">
            {text.leader && <i className="hexlabel__dot" style={{ background: css(pal.party[text.leader]) }} />}
            {text.lead}
          </span>
          {text.extra && <span className="hexlabel__extra">{text.extra}</span>}
        </>
      ))}
    </div>
  )
}

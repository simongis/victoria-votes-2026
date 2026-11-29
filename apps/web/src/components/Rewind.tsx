import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Tick } from '../data/types'
import type { ViewAction, ViewState } from '../state/view'
import type { BaseState } from '../state/timeState'
import { shownIndex } from '../state/view'
import { currentMotion, usePresence } from './DistrictPanel'
import { setPhoneBit } from '../state/phoneBits'
import { chooseAxisTicks, endLabel as endLabelFor } from '../derive/rewindAxis'

const SPEEDS = [1, 4, 8]

/** Phones are under 1024 px, the same break the Rewind card goes compact at (app.css). */
const PHONE_QUERY = '(max-width: 1023.98px)'
/** Width of a label at the axis' 10px type, a little over, so the gap holds without measuring each one. */
const textW = (s: string): number => s.length * 6 + 2
const PHONE_GAP = 8
const DESKTOP_GAP = 22

interface Props {
  view: ViewState
  ticks: Tick[]
  label: (ms: number) => string
  dispatch: (a: ViewAction) => void
  /** What Back to now returns to: live, paused or final (ADR 0024). Final reads "Back to final". */
  base: BaseState
  /** VE-340: the night's history is still loading; Rewind waits (a one-tick night has nothing to scrub). */
  pending?: boolean
}

/**
 * Rewind as a pull-up: closed at rest (open on now), it scrubs and plays every tick so far. A small sparkline of
 * statewide % counted sits behind the slider to show the shape of the night. While the viewer is behind the latest tick
 * the button turns into "Back to now" (or "Back to final") in the rewind violet, and the top band's pill says
 * Rewinding (ADR 0024); the scrubber stays in the panel just above it.
 */
export function Rewind({ view, ticks, label, dispatch, base, pending = false }: Props) {
  const n = view.nowIdx
  // The panel stays mounted for its leave animation (see usePresence); the stage makes room in step via CSS on .app.
  const motion = currentMotion()
  const { present, closing } = usePresence(view.rewindOpen, motion)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = panel.current
    if (!el) return
    if (closing) el.setAttribute('inert', '')
    else el.removeAttribute('inert')
  }, [closing, present])
  // VE-144a: on a phone the footer strip is gone at rest and "Rewind the night" in the View sheet is the way in.
  useEffect(() => {
    // VE-340: not offered while the night's history loads, the same as the disabled handle.
    if (pending) return
    setPhoneBit('rewind', { toggle: () => dispatch({ type: 'rewind' }) })
    return () => setPhoneBit('rewind', null)
  }, [dispatch, pending])
  // The track's width decides how many hour ticks fit (VE-168). 150 is a phone's before the first measure.
  const [trackW, setTrackW] = useState(150)
  const roRef = useRef<ResizeObserver | null>(null)
  const trackRef = useCallback((el: HTMLDivElement | null) => {
    roRef.current?.disconnect()
    roRef.current = null
    if (!el) return
    setTrackW(el.clientWidth || 150)
    roRef.current = new ResizeObserver(() => setTrackW(el.clientWidth || 150))
    roRef.current.observe(el)
  }, [])
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY)
    const on = () => setPhone(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const startLabel = ticks[0] ? label(ticks[0].snapshotAt) : ''
  // The last tick's time decides the final label ("Final · Fri 4 Dec"); while counting it is "Now".
  const endLabel = endLabelFor(base, ticks[n]?.snapshotAt ?? 0)
  // Measure the end labels once drawn: a long "Final · Fri 4 Dec" or a wide font would otherwise be estimated short and a mark would touch it.
  const startRef = useRef<HTMLSpanElement>(null)
  const endRef = useRef<HTMLSpanElement>(null)
  const [endW, setEndW] = useState<{ left: number | null; right: number | null }>({ left: null, right: null })
  useLayoutEffect(() => {
    const left = startRef.current ? Math.ceil(startRef.current.getBoundingClientRect().width) : null
    const right = endRef.current ? Math.ceil(endRef.current.getBoundingClientRect().width) : null
    setEndW((w) => (w.left === left && w.right === right ? w : { left, right }))
  }, [startLabel, endLabel, present, trackW])
  const hours = useMemo(
    () =>
      chooseAxisTicks(
        ticks.slice(0, n + 1).map((t) => t.snapshotAt),
        { width: trackW, leftEnd: endW.left ?? textW(startLabel), rightEnd: endW.right ?? textW(endLabel), gap: phone ? PHONE_GAP : DESKTOP_GAP },
        false, // VE-342: one form everywhere ("7 pm"), the same as the pill and the end labels; phones used to drop the space.
      ),
    [ticks, n, trackW, phone, startLabel, endLabel, endW],
  )
  const shown = shownIndex(view)
  const live = view.viewIdx === null
  const peak = Math.max(1, ...ticks.slice(0, n + 1).map((t) => t.countedPct))
  const xs = (i: number) => (n <= 0 ? 0 : (i / n) * 100)
  let d = ''
  for (let i = 0; i <= n; i++) d += `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(2)},${(24 - (ticks[i]!.countedPct / peak) * 22).toFixed(2)}`

  return (
    <div className={`rewind${view.rewindOpen ? ' rewind--open' : ''}`}>
      <div className="rewind__bar">
        {live ? (
          <button
            type="button"
            className="rewind__handle"
            aria-expanded={view.rewindOpen}
            aria-controls="rewind-panel"
            disabled={pending}
            aria-busy={pending || undefined}
            title={pending ? 'Loading the night' : undefined}
            onClick={() => dispatch({ type: 'rewind' })}
          >
            {/* Material Symbols "history": a clock face with a counter-clockwise arrow. The button's text is its accessible name. */}
            <svg className="rewind__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden focusable="false">
              <path
                fill="currentColor"
                d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"
              />
            </svg>
            Rewind
          </button>
        ) : (
          <button type="button" className="rewind__handle rewind__back" data-testid="back-to-now" onClick={() => dispatch({ type: 'live' })}>
            {/* Material Symbols "skip_next": jump to the end, which is now. The text stays as the accessible name. */}
            <svg className="rewind__icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden focusable="false">
              <path fill="currentColor" d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
            {base === 'final' ? 'Back to final' : 'Back to now'}
          </button>
        )}
      </div>
      {present && (
        <div ref={panel} className="rewind__panel" id="rewind-panel" data-motion={motion} data-state={closing ? 'closing' : 'open'}>
          <button
            type="button"
            className="icon-btn rewind__play"
            aria-label={view.playing ? 'Pause playback' : 'Play the night'}
            title={view.playing ? 'Pause playback' : 'Play the night'}
            disabled={n <= 0}
            onClick={() => dispatch({ type: view.playing ? 'pause' : 'play' })}
          >
            {view.playing ? '❚❚' : '▶'}
          </button>
          <div className="rewind__track" ref={trackRef}>
            <svg className="rewind__spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden>
              {d && <path d={`${d}L100,24L0,24Z`} />}
            </svg>
            <input
              type="range"
              min={0}
              max={Math.max(0, n)}
              step={1}
              value={Math.max(0, shown)}
              aria-label="Results time"
              aria-valuetext={shown < 0 ? 'No results yet' : live ? `${base === 'final' ? 'Final' : 'Now'}, ${label(ticks[shown]!.snapshotAt)}` : label(ticks[shown]!.snapshotAt)}
              onChange={(e) => dispatch({ type: 'scrub', idx: Number(e.target.value) })}
            />
            <div className="rewind__ends" aria-hidden>
              <span ref={startRef}>{startLabel}</span>
              {hours.map((h) => (
                <span key={h.at} className="rewind__hour" data-testid="rewind-hour" style={{ left: `calc(8px + (100% - 16px) * ${h.at})` }}>
                  {h.label}
                </span>
              ))}
              <span ref={endRef}>{endLabel}</span>
            </div>
          </div>
          <div className="segmented" role="group" aria-label="Playback speed">
            {SPEEDS.map((sp) => (
              <button key={sp} type="button" aria-pressed={view.speed === sp} onClick={() => dispatch({ type: 'speed', speed: sp })}>
                {sp}x
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

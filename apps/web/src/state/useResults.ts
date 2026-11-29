import { useEffect, useState } from 'react'
import type { StatusAttributes } from '@vic26/schema'
import type { ResultsSource } from '../data/source'
import type { Statics, Timeline } from '../data/types'
import { startPolling } from '../data/pollLoop'
import { retryLoad } from '../data/retryLoad'
import { isStatusRow, shouldFetch, type HeldStamp } from '../derive/status'

export interface Results {
  statics: Statics | null
  status: StatusAttributes | null
  timeline: Timeline | null
  /** Last error from a poll; data on screen is kept (hold last good). */
  error: string | null
  /** A few words when polling is degraded (falling back to AGOL, or backing off), else null. Nothing shows at rest. */
  pollNote: string | null
  /** The status table has been read once without failing (a row, or the empty table before the first publish). */
  statusRead: boolean
}

export type StatusOutcome = 'row' | 'no-row-yet' | 'failed'

/**
 * What one status read means. No row at all is the quiet before-results state only while no row has been seen in
 * this page session; after one has been, an empty table is a failed read and hold last good applies (hard rule 5,
 * VE-233). A malformed row is always a failed read.
 */
export function readStatusOutcome(s: unknown, sawRow: boolean): StatusOutcome {
  if (s === null) return sawRow ? 'failed' : 'no-row-yet'
  return isStatusRow(s) ? 'row' : 'failed'
}

/**
 * VE-340: on the first load, draw the current figures (one cheap read) before the night's history, so a slow phone shows
 * the headline, tally and map within seconds. Once history is held, a new snapshot is a small incremental read, so the
 * latest step is skipped. A failed latest read only costs the early draw; a failed history read rejects (VE-338).
 */
export async function loadFigures(
  source: Pick<ResultsSource, 'timeline' | 'latest'>,
  haveHistory: boolean,
  show: (t: Timeline) => void,
): Promise<Timeline> {
  if (!haveHistory && source.latest) {
    const early = await source.latest().catch(() => null)
    if (early) show(early)
  }
  return source.timeline()
}

/**
 * Checks status on the polite schedule of data/pollPlan.ts (VE-54) and fetches the timeline only when status says
 * there is something new (and the kill switch allows it). Everything on screen stays put through a failed poll.
 */
export function useResults(source: ResultsSource, opts: { publicBuild?: boolean } = {}): Results {
  const publicBuild = opts.publicBuild === true
  const [statics, setStatics] = useState<Statics | null>(null)
  const [status, setStatus] = useState<StatusAttributes | null>(null)
  const [timeline, setTimeline] = useState<Timeline | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pollNote, setPollNote] = useState<string | null>(null)
  const [statusRead, setStatusRead] = useState(false)

  useEffect(() => {
    let alive = true
    // VE-338: a dropped first request is retried (2, 4, 8, then every 15 s) instead of leaving the map empty until a reload.
    const load = retryLoad(
      () => source.statics(),
      (e) => alive && setError(`Could not load the district shapes: ${String(e)}`),
    )
    void load.promise.then((s) => alive && setStatics(s))
    return () => {
      alive = false
      load.cancel()
    }
  }, [source])

  useEffect(() => {
    let alive = true
    let held: HeldStamp | null = null
    let sawRow = false
    let haveHistory = false
    // startPolling runs one check at a time, so there is no in-flight guard here.
    const check = async () => {
      const raw = await source.status()
      const outcome = readStatusOutcome(raw, sawRow)
      if (outcome === 'no-row-yet') {
        // Before the first live publish: no error, no retry note, keep polling for the first row.
        if (alive) {
          setError(null)
          setStatusRead(true)
        }
        return { snapshotAt: null, state: null }
      }
      // A malformed row, or an empty table after a row was seen, is a failed read: everything on screen stays (hold last good).
      if (outcome === 'failed' || !isStatusRow(raw)) {
        throw new Error(raw === null ? 'The status table read empty after a row was seen' : 'The status row is not readable')
      }
      const s = raw
      if (!alive) return { snapshotAt: null, state: null }
      sawRow = true
      setStatusRead(true)
      setStatus(s)
      // A public build never fetches the figures behind a row that is not live data (hard rule 2).
      if (!(publicBuild && s.data_mode !== 'live') && shouldFetch(held, s)) {
        const t = await loadFigures(source, haveHistory, (early) => alive && setTimeline(early))
        if (!alive) return { snapshotAt: s.snapshot_at, state: s.state }
        held = { snapshot_id: s.snapshot_id, ingested_at: s.ingested_at }
        haveHistory = true
        setTimeline(t)
      }
      setError(null)
      return { snapshotAt: s.snapshot_at, state: s.state }
    }
    const stop = startPolling({
      // The replay source runs on a demo clock, so it keeps its own fixed interval.
      fixedMs: source.kind === 'replay' ? source.pollMs : undefined,
      check: () =>
        check().catch((e: unknown) => {
          if (alive) setError(String(e))
          throw e
        }),
      onCycle: (errors) => {
        if (!alive) return
        setPollNote(errors > 0 ? 'Retrying shortly' : source.fallback?.() ? 'Using the backup status check' : null)
      },
    })
    return () => {
      alive = false
      stop()
    }
  }, [source, publicBuild])

  return { statics, status, timeline, error, pollNote, statusRead }
}

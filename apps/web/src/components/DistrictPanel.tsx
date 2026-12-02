import { useEffect, useRef, useState } from 'react'
import type { CandidateAttributes, DistrictStatic, PartyBucket } from '@vic26/schema'
import { WITHHELD_LINE, type Seat } from '../derive/seats'
import { bucketLeadNote, bucketRowNames, fpDisclosureLabel, nightLabels, votesRounded } from '../derive/panel'
import { leadFact, prefsFact, signedPts, swingFact } from '../derive/panelFacts'
import { changeWords } from '../derive/changeWords'
import { SHORT, seatChip } from '../derive/seatCard'
import type { Colour } from '../state/view'
import { ChangeLine } from './SeatCard'
import { sparkPath } from '../derive/pulse'
import { num, personName } from '../format'
import { PARTY_NAMES } from '../parties'
import { css, usePalette } from '../theme/theme'
import { getMotion } from '../state/motion'
import { leaderCss, partyCss } from '../views/encoding'
import { earlyCountLine } from '../derive/earlyCount'
import { runnerUpLine } from '../derive/runnerUp'
import { pairDoubtLine, pairDoubtNote, seatLeadWords, type PairDoubt } from '../derive/pairNote'
import { midlineInk } from '../derive/midline'
import { InfoButton } from './InfoButton'
import { fpChangeItems } from './swing/fpChange'
import { onFill } from './map/ink'
import { useFpBaseline } from './swing/useFpBaseline'
import { ProfileSection } from './ProfileSection'
import { FORECAST_BASE, forecastHref, seatLabel } from './explore/forecastLink'
import { FLOAT_ROW_PX, PANEL_HALF, sheetGrows } from './sheet/sheet'
import { PANEL_SHEET_QUERY, panelSheetMemory, useSheet } from './sheet/useSheet'
import '../styles/panel.css'

interface Props {
  seat: Seat
  /** null while loading or when the source cannot say (playing, or a past tick on AGOL). */
  candidates: CandidateAttributes[] | null
  onClose: () => void
  /** The leave animation is running: the panel is inert and no longer takes focus. */
  closing?: boolean
  /** 'full' plays the slide and fades; 'reduced' shows and hides at once (the CSS keys on this, not on the media query, so ?motion=1 and ?motion=0 agree with the JS). */
  motion?: 'full' | 'reduced'
  /** The seat's 2022 facts, for the swing or new-contest row (VE-325: drawn from figures, no longer a sentence from App). */
  district?: DistrictStatic
  /** The seat's margin at every tick of the night, for the panel-width line. */
  night?: Night | null
  /** Informal votes as a share, when the source carries it. */
  informal?: number | null
  /** VE-165: every seat is declared (Final), so the share counted is called turnout. */
  turnout?: boolean
  /** VE-208b: this panel took over from the polling place panel, so it keeps the frame still (no slide) and takes focus. */
  handoff?: boolean
  /** VE-208b: under Polling places, the seat's places as links that open a place's panel. */
  places?: { id: number; name: string }[] | null
  onPickPlace?: (id: number) => void
  /** VE-226 (finding 13): a replay-only line for a seat the replay has no figures for (Narracan in 2022). */
  note?: string | null
  /** VE-328: the colour on screen when the panel opened; under Changing hands ('gains') the panel adds the change line under the chip. */
  colour?: Colour
}

export interface Night {
  series: readonly (number | null)[]
  /** Ticks in the whole night, the width the line is spread over. */
  total: number
  startLabel: string
  endLabel: string
  /** VE-340: the night's history is still loading, so the line waits and says so quietly. */
  pending?: boolean
}

/** Reads the current motion setting (the Animations switch, or the ?motion override the demo and e2e use). */
// Shared with Rewind; they belong in one small module, which is outside this brief's allow-list (controller to move).
// eslint-disable-next-line react-refresh/only-export-components
export function currentMotion(): 'full' | 'reduced' {
  return getMotion()
}

/** The exit duration from the token, so CSS stays the one place the number lives. */
function exitMs(): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--motion-exit').trim()
  const n = parseFloat(raw)
  return Number.isFinite(n) ? (raw.endsWith('ms') ? n : n * 1000) : 200
}

/**
 * Keeps a panel mounted while its leave animation plays. `present` is whether to render; `closing` is the leave phase.
 * Reduced motion skips the phase. A timer rather than animationend, so a panel that never animates still goes.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function usePresence(open: boolean, motion: 'full' | 'reduced', instant = false) {
  const [done, setDone] = useState(!open)
  if (open && done) setDone(false)
  // VE-208b: another panel is taking this one's place, so it goes at once rather than playing a leave beside the arrival.
  if (!open && instant && !done) setDone(true)
  const leaving = !open && !done && motion === 'full'
  useEffect(() => {
    if (!leaving) return
    const t = window.setTimeout(() => setDone(true), exitMs() + 40)
    return () => window.clearTimeout(t)
  }, [leaving])
  return { present: open || leaving, closing: leaving }
}

/**
 * The panel as the app mounts it: stays on screen for its leave animation (the last seat's figures, not a blank), and
 * hands keyboard focus back at once so the seats rail can restore it to the row that opened the panel.
 */
export function DistrictPanelHost({ seat, candidates, onClose, district, night, informal, turnout, handoff = false, places, onPickPlace, note = null, colour }: { colour?: Colour; seat: Seat | null; candidates: CandidateAttributes[] | null; onClose: () => void; district?: DistrictStatic; night?: Night | null; informal?: number | null; turnout?: boolean; handoff?: boolean; places?: { id: number; name: string }[] | null; onPickPlace?: (id: number) => void; note?: string | null }) {
  const [shown, setShown] = useState<{ seat: Seat; candidates: CandidateAttributes[] | null } | null>(null)
  if (seat && (shown?.seat !== seat || shown.candidates !== candidates)) setShown({ seat, candidates })
  const motion = currentMotion()
  const { present, closing } = usePresence(seat !== null, motion, handoff)
  useEffect(() => {
    if (!closing) return
    const a = document.activeElement
    if (a instanceof HTMLElement && a.closest('[data-testid="district-panel"]')) a.blur()
  }, [closing])
  // Whether this panel arrived in place of the polling place panel is fixed when it mounts: the frame must not slide later.
  const [swap, setSwap] = useState(false)
  const [was, setWas] = useState(false)
  if (present !== was) {
    setWas(present)
    setSwap(present && handoff)
  }
  if (!present || !shown) return null
  return <DistrictPanel {...shown} onClose={onClose} closing={closing} motion={motion} district={district} night={night} informal={informal} turnout={turnout} handoff={swap} places={places} onPickPlace={onPickPlace} note={note} colour={colour} />
}

/** One side of the two-candidate count: candidate name (when the source has candidates), party code, share and votes. */
function Side({ name, party, pct, votes, end }: { name: string | null; party: PartyBucket | null; pct: number; votes: number | null; end?: boolean }) {
  return (
    <div className={end ? 'tc__side tc__side--end' : 'tc__side'}>
      {name && <b className="tc__name">{name}</b>}
      <span className="tc__party">{party ? <Code p={party} /> : 'Other'}</span>
      <span className="tc__pct">{pct.toFixed(1)}%</span>
      {votes !== null && <span className="tc__votes">{num.format(votes)} votes</span>}
    </div>
  )
}

/**
 * The ABC-style seat card head: both candidates either end of one bar with the 50% tick. VE-325: no "After preferences"
 * heading (the bar implies it) and party codes in colour; how many votes it rests on moved to More about the count.
 */
function TwoCandidate({ seat: s, candidates, early = false, label = "VEC's early count" }: { seat: Seat; candidates: CandidateAttributes[] | null; early?: boolean; /** The small heading over a quiet bar; ADR 0044 uses "VEC's count" for a seat that is not an early count. */ label?: string }) {
  const pal = usePalette()
  const tcp = s.tcp!
  // The feed's two-candidate votes pick the pair; without them (replay, past ticks) the parties stand in for names.
  const pair = (candidates ?? []).filter((c) => (c.tcp_votes ?? 0) > 0).sort((a, b) => (b.tcp_votes ?? 0) - (a.tcp_votes ?? 0))
  const ca = pair.find((c) => c.party === tcp.a) ?? null
  const cb = tcp.b ? pair.find((c) => c.party === tcp.b && c !== ca) ?? null : null
  const pctB = 100 - tcp.pctA
  // VE-284: the 50% line sits on the leader's fill, so its ink follows that colour.
  const midInk = tcp.pctA >= 50 || !tcp.b ? midlineInk(pal.party[tcp.a]) : midlineInk(pal.party[tcp.b])
  return (
    <div className={early ? 'tc tc--early' : 'tc'} data-testid="panel-tcp">
      {/* VE-348: in a wrong-pair seat this bar is the VEC's early count, not the race; quieter and labelled as such. */}
      {early && <p className="tc__label" data-testid="panel-tcp-label">{label}</p>}
      <div className="tc__row">
        <Side name={ca ? personName(ca.candidate_name) : null} party={tcp.a} pct={tcp.pctA} votes={ca?.tcp_votes ?? null} />
        <Side name={cb ? personName(cb.candidate_name) : null} party={tcp.b} pct={pctB} votes={cb?.tcp_votes ?? null} end />
      </div>
      <div className="tc__bar" role="img" aria-label={`Two-candidate count: ${tcp.pctA.toFixed(1)}% to ${pctB.toFixed(1)}%, tick at 50%`}>
        <span style={{ width: `${tcp.pctA}%`, background: partyCss(tcp.a, pal) }} />
        <span style={{ width: `${pctB}%`, background: tcp.b ? partyCss(tcp.b, pal) : 'var(--color-border-strong)' }} />
        <span className="gauge__mark tc__mid" data-ink={midInk} style={{ left: '50%' }} />
      </div>
    </div>
  )
}

/** A party code (LAB, LIB, ON) in its party's colour: Simon's short names for the top of the panel and its folded facts. */
function Code({ p }: { p: PartyBucket }) {
  const pal = usePalette()
  return (
    <b className="pcode" style={{ color: css(pal.party[p]) }}>
      {SHORT[p]}
    </b>
  )
}

/** A thin bar for a share, 0 to 1, in place of a sentence. */
function Meter({ share }: { share: number }) {
  return (
    <span className="more__meter" aria-hidden>
      <span style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
    </span>
  )
}

/**
 * VE-325: the facts that used to be sentences under the bar, folded behind one button and drawn as short labelled rows:
 * counted, still to count, the lead, preferences counted, first-preference change, swing or new contest, and the 2022 holder.
 * Always in the DOM (hidden while closed) so screen readers and the specs can reach it.
 */
function MoreAboutCount({ seat: s, district, candidates, turnout }: { seat: Seat; district: DistrictStatic | undefined; candidates: CandidateAttributes[]; turnout: boolean }) {
  const [open, setOpen] = useState(false)
  const fpBase = useFpBaseline()
  const items = fpChangeItems(s, fpBase?.get(s.id))
  const formal = candidates.reduce((n, c) => n + (c.fp_votes ?? 0), 0)
  const pairVotes = (p: PartyBucket | null | undefined) => (p ? candidates.find((c) => c.party === p && (c.tcp_votes ?? 0) > 0)?.tcp_votes ?? null : null)
  const va = pairVotes(s.tcp?.a)
  const vb = pairVotes(s.tcp?.b)
  const lead = s.noRunnerUp ? null : leadFact(s,va !== null && vb !== null ? { a: va, b: vb } : null, formal || null)
  const prefs = s.tcp && !s.tcpWithheld ? prefsFact((va ?? 0) + (vb ?? 0), formal) : null
  // ADR 0044: for a pair without the runner-up, the pair's lead and swing are not the seat's result, so they are not listed.
  const swing = s.noRunnerUp ? null : swingFact(s, district)
  const doubt = pairDoubtNote(s)
  const since = s.baseNote || '2022'
  const left = s.state === 'won' || s.stillToCount === null ? null : votesRounded(s.stillToCount)
  return (
    <section className="more" data-testid="panel-more">
      <button type="button" className="more__toggle" aria-expanded={open} aria-controls={`more-${s.id}`} onClick={() => setOpen((o) => !o)}>
        More about the count
      </button>
      <dl className="more__rows" id={`more-${s.id}`} hidden={!open}>
        {s.pct !== null && (
          <div className="more__row">
            <dt>{turnout ? 'Turnout' : 'Counted'}</dt>
            <dd data-testid="panel-gauge"><Meter share={s.pct / 100} />{Math.round(s.pct)}%</dd>
          </div>
        )}
        {left !== null && left > 0 && (
          <div className="more__row">
            <dt>Still to count</dt>
            <dd data-testid="panel-left">about {num.format(left)} votes</dd>
          </div>
        )}
        {lead && (
          <div className="more__row">
            <dt>{lead.kind === 'projected' ? 'Projected lead' : 'Lead counted'}</dt>
            <dd data-testid="panel-margin">
              <Code p={lead.party} />{' '}
              {lead.kind === 'projected'
                ? lead.votes === 0 ? 'under 100' : `about ${num.format(lead.votes)}`
                : lead.votes <= 0 ? 'level' : `${num.format(lead.votes)}${lead.of === null ? '' : ` of ${num.format(lead.of)}`} votes`}
            </dd>
          </div>
        )}
        {prefs && (
          <div className="more__row">
            <dt>Preferences counted</dt>
            <dd data-testid="panel-tcp-basis"><Meter share={prefs.share} />{num.format(prefs.counted)} of {num.format(prefs.of)}</dd>
          </div>
        )}
        {doubt && (
          <div className="more__row">
            <dt>Final two</dt>
            <dd data-testid="panel-pair-note">VEC counting <Code p={doubt.a} /> v <Code p={doubt.b} />, may differ</dd>
          </div>
        )}
        {items.length > 0 && (
          <div className="more__row">
            <dt>First preferences since {since}</dt>
            <dd data-testid="panel-fpchange" className="more__moves">
              {items.map((i) => (
                <span key={i.party ?? 'others'}>
                  <Code p={i.party ?? 'OTH'} /> {i.fresh ? `new ${i.share.toFixed(1)}%` : signedPts(i.change ?? 0)}
                </span>
              ))}
            </dd>
          </div>
        )}
        {swing && (
          <div className="more__row">
            <dt>{swing.kind === 'swing' ? `Swing since ${since}` : 'New contest'}</dt>
            <dd data-testid="panel-swing">
              {swing.kind === 'swing' ? (
                Math.round(Math.abs(swing.labor) * 10) === 0 ? 'None' : <><Code p="ALP" /> {signedPts(swing.labor)}</>
              ) : (
                <><Code p={swing.now[0]} /> v <Code p={swing.now[1]} />, was <Code p={swing.then[0]} /> v <Code p={swing.then[1]} /></>
              )}
            </dd>
          </div>
        )}
        <div className="more__row">
          <dt>{s.base ? `Held in ${since}` : 'Seat'}</dt>
          <dd data-testid="panel-held">{s.base ? <Code p={s.base} /> : 'New seat'}</dd>
        </div>
      </dl>
    </section>
  )
}

const NIGHT_W = 280
const NIGHT_H = 56
const NIGHT_RANGE = 30

/** The rail's count pulse at panel width: the dashed line is the 2022 holder's level; above it the holder is ahead. */
function NightLine({ seat: s, night, doubt }: { seat: Seat; night: Night; doubt: PairDoubt | null }) {
  const pal = usePalette()
  const d = night.pending ? '' : sparkPath(night.series, night.total, NIGHT_W, NIGHT_H, NIGHT_RANGE)
  // VE-324: with the VEC's pair in doubt the line is that pair's margin, so it is named as such.
  // ADR 0044: likewise for a pair without the runner-up, whose margin is not the seat's result.
  const shownPair = doubt ?? s.noRunnerUp ?? null
  const sides = nightLabels({ holder: s.base ? PARTY_NAMES[s.base] : null, pair: shownPair ? { a: PARTY_NAMES[shownPair.a], b: PARTY_NAMES[shownPair.b] } : null })
  return (
    <figure className="night" data-testid="panel-night">
      <h3 className="panel__h">{sides.heading}</h3>
      <div className="night__plot">
        {/* The axis in words: the dashed middle is level, above it the 2022 holder leads (VE-129, FB-145). */}
        <span className="night__axis" aria-hidden><span>{sides.above}</span><span>{sides.below}</span></span>
        <svg viewBox={`0 0 ${NIGHT_W} ${NIGHT_H}`} preserveAspectRatio="none" role="img" aria-label={`The seat's lead over the night. Above the dashed middle line ${sides.above}, below it ${sides.below}.`}>
          <line className="spark__mid" x1="0" x2={NIGHT_W} y1={NIGHT_H / 2} y2={NIGHT_H / 2} />
          {d && <path className="night__line" d={d} style={{ stroke: leaderCss(s, pal) }} />}
        </svg>
      </div>
      <figcaption>{night.pending ? <span data-testid="night-loading">Loading the night</span> : <><span>{night.startLabel}</span><span>{night.endLabel}</span></>}</figcaption>
    </figure>
  )
}

/** The selected district: who is ahead, how far counted, the 2CP split and first preferences. */
export function DistrictPanel({ seat: s, candidates, onClose, closing = false, motion = 'full', district, night = null, informal = null, turnout = false, handoff = false, places = null, onPickPlace, note = null, colour }: Props) {
  const pal = usePalette()
  const root = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // A new seat starts at the top. Arriving from the polling place panel, the heading takes focus (screen readers and keyboard).
  useEffect(() => {
    if (root.current) root.current.scrollTop = 0
  }, [s.id])
  useEffect(() => {
    if (handoff) heading.current?.focus({ preventScroll: true })
  }, [handoff])
  // React 18 has no `inert` prop; a leaving panel must not be tabbable or clickable.
  useEffect(() => {
    const el = root.current
    if (!el) return
    if (closing) el.setAttribute('inert', '')
    else el.removeAttribute('inert')
  }, [closing])
  // VE-228 (ADR 0035): on a phone the panel is the shared bottom sheet. It opens at half (or, taking over from the polling place
  // panel, at the height that one was left at); a drag well below peek closes it, as the X does.
  const sheet = useSheet(root, {
    query: PANEL_SHEET_QUERY,
    initial: handoff ? panelSheetMemory.last : 'half',
    share: PANEL_HALF,
    full: true,
    gap: FLOAT_ROW_PX,
    fit: true,
    below: 'close',
    onClose,
    scroller: () => root.current?.querySelector<HTMLElement>('.panel__body') ?? null,
  })
  const { set: setSheet } = sheet
  useEffect(() => {
    panelSheetMemory.last = sheet.detent
  }, [sheet.detent])
  // A new seat (a tap on the map or a row) opens at half, the height the map frames it above (ADR 0032).
  const shownSeat = useRef(s.id)
  useEffect(() => {
    if (shownSeat.current === s.id) return
    shownSeat.current = s.id
    setSheet('half')
  }, [s.id, setSheet])
  // Every candidate now (they sit behind a disclosure); party buckets stand in when candidates are not available.
  const fpCands = candidates ? [...candidates].sort((a, b) => (b.fp_votes ?? 0) - (a.fp_votes ?? 0)).filter((c) => (c.fp_votes ?? 0) > 0) : []
  // VE-111: one row per candidate, named with the party in words; the two still in the count at the end are marked.
  // Party buckets stand in (no names, no pair) when the source carries no candidates.
  const fpRows: { key: string | number; party: PartyBucket; name: string; partyText: string | null; pct: number | null; votes: number | null; pair: boolean }[] = fpCands.length
    ? fpCands.map((c) => ({ key: c.candidate_id, party: c.party, name: personName(c.candidate_name), partyText: c.party === 'OTH' && c.affiliation_name ? c.affiliation_name : PARTY_NAMES[c.party], pct: c.fp_pct, votes: c.fp_votes, pair: !s.tcpWithheld && (c.tcp_votes ?? 0) > 0 }))
    : s.fp.map((f) => ({ key: f.party, party: f.party, ...bucketRowNames(f.party), pct: f.pct, votes: f.votes, pair: false }))
  const fpTop = Math.max(1, ...fpRows.map((r) => r.pct ?? 0))
  // VE-254 (F3): with party bars only, say why the leader (one candidate) can sit below a group's total.
  const fpNote = fpCands.length ? null : bucketLeadNote(s.leader ?? s.fpLeader ?? null, fpRows)
  // VE-325: the card's chip, so the hover card and the panel always say the same.
  // ADR 0042 (VE-351): a wrong-pair seat has no party leader but keeps the chip (In doubt) and its words; the first-preference leader is only named in them.
  const shownLeader = s.leader ?? (s.wrongPair ? (s.fpLeader ?? null) : null)
  const chip = s.leader || s.wrongPair ? seatChip(s) : null
  const hasNight = !!night && night.series.some((v) => v !== null)
  // VE-324: the night line names the VEC's counted pair when the leader is outside it (ADR 0041).
  const doubt = pairDoubtNote(s)
  const leadWords = seatLeadWords(s)
  return (
    <aside ref={root} className="panel" aria-label={`${s.name} district`} data-testid="district-panel" data-motion={motion} data-state={closing ? 'closing' : 'open'} data-handoff={handoff || undefined}>
      <button type="button" className="panel__grip" data-testid="panel-grip" aria-expanded={sheet.detent !== 'peek'} aria-label={sheetGrows(sheet) ? 'Show more' : 'Show less'} onClick={sheet.step} {...sheet.zone} />
      <div className="panel__head" {...sheet.zone}>
        {/* Keyed by seat: switching seats cross-fades the name rather than re-sliding the panel. */}
        <h2 key={s.id} ref={heading} tabIndex={-1}>{s.name}</h2>
        <span className="panel__tools">
          {hasNight && (
            <InfoButton label="About the night line">
              <p>{doubt || s.noRunnerUp ? "The line shows how far ahead each side of the VEC's counted pair was through the night. It breaks where the VEC changed the pair. On the dashed line they are level." : 'The line shows how far ahead each side was through the night. On the dashed line they are level. Above it the 2022 holder leads; below it they trail.'}</p>
            </InfoButton>
          )}
          <button type="button" className="icon-btn" aria-label="Close district panel" onClick={onClose}>
            ✕
          </button>
        </span>
      </div>
      <div className="panel__body" key={s.id}>
      {/* VE-325 (Simon's option C): the answer first, as the seat card says it (same chip), then the two-candidate bar. */}
      <div className="panel__status" data-sheet-peek>
        <p className="panel__lead" data-testid="panel-chiprow" data-leader={s.leader ? PARTY_NAMES[s.leader] : undefined}>
          {chip ? (
            <>
              <span className={`seatcard__chip panel__chip${chip.party ? '' : ' seatcard__chip--doubt'}`} data-testid="panel-chip" style={chip.party ? { background: css(pal.party[chip.party]), color: onFill(pal.party[chip.party]) } : undefined}>
                {chip.text}
              </span>
              {/* In doubt says how sure, not who: the leader stays in view beside it. */}
              {!chip.party && shownLeader && (
                <span className="panel__ahead" data-testid="panel-ahead">
                  {/* VE-348 (ADR 0041): outside the VEC's pair the leader leads the first preferences, not the pair's bar. */}
                  <Code p={shownLeader} /> {leadWords ?? 'ahead'}
                </span>
              )}
            </>
          ) : (
            <span className="panel__muted">No figures yet</span>
          )}
          {s.pct !== null && (
            <span className="panel__counted" data-testid="panel-counted">
              <b>{s.pct.toFixed(1)}%</b> {turnout ? 'turnout' : 'counted'}
            </span>
          )}
        </p>
        {/* VE-348: said at rest, right under the head, so the bar below reads as the VEC's count and not as the race. */}
        {leadWords && doubt && <p className="panel__pairline" data-testid="panel-pair-line">{pairDoubtLine(doubt)}</p>}
        {/* ADR 0043 (VE-354): the VEC's 2CP is too early to read; say who leads on first preferences, in the same words as the card. */}
        {s.earlyCount && s.leader && <p className="panel__pairline" data-testid="panel-early-line">{earlyCountLine(PARTY_NAMES[s.leader])}</p>}
        {/* ADR 0044 (VE-359): the VEC's pair leaves out the first-preference runner-up. Said at rest, in the card's words; no prediction. */}
        {s.noRunnerUp && <p className="panel__pairline" data-testid="panel-no-runner-up">{runnerUpLine(s.noRunnerUp)}</p>}
        {colour === 'gains' && s.leader && <ChangeLine change={changeWords(s)} />}
      </div>
      {note && <p className="panel__note" data-testid="panel-replay-note">{note}</p>}
      {s.tcpWithheld ? (
        <p className="panel__note" data-testid="panel-tcp">{WITHHELD_LINE}</p>
      ) : s.tcp ? (
        <TwoCandidate seat={s} candidates={candidates} early={leadWords !== null || !!s.noRunnerUp} label={leadWords !== null || s.earlyCount ? undefined : "VEC's count"} />
      ) : s.earlyCount ? null : s.leader ? (
        <p className="panel__note" data-testid="panel-tcp">Two-candidate count not in yet</p>
      ) : null}
      <MoreAboutCount seat={s} district={district} candidates={fpCands} turnout={turnout} />
      {fpRows.length > 0 && (
        <section className="panel__fp" data-testid="panel-fp" aria-label="First preferences">
          <h3 className="panel__h">{fpDisclosureLabel(fpCands.length)}</h3>
          <ol className="cands" aria-label={fpCands.length ? 'First preferences, candidates' : 'First preferences, by party'}>
            {fpRows.map((r) => (
              <li key={r.key} className="cand" data-testid="cand" data-pair={r.pair || undefined}>
                <span className="cand__top">
                  <span className="cands__name">
                    <b>{r.name}</b>
                    {r.partyText && <span className="cand__party">{r.partyText}</span>}
                    {/* VE-226 (finding 5): the pair is the VEC's pick before the count, and can be wrong, so it is named as the VEC's count. */}
                    {r.pair && <span className="flag cand__pair" title="The VEC picks the two it expects to finish first and second and counts preferences between them. Its pick can be wrong.">VEC&apos;s two-candidate count</span>}
                  </span>
                  <span className="cands__v">{r.pct === null ? '-' : `${r.pct.toFixed(1)}%`}</span>
                  {r.votes !== null && <span className="cand__votes">{num.format(r.votes)}</span>}
                </span>
                <span className="cand__bar" aria-hidden>
                  <span style={{ width: `${r.pct === null ? 0 : (100 * r.pct) / fpTop}%`, background: partyCss(r.party, pal) }} />
                </span>
              </li>
            ))}
          </ol>
          {fpNote && <p className="panel__fpnote" data-testid="panel-fp-note">{fpNote}</p>}
        </section>
      )}
      {hasNight && night && <NightLine seat={s} night={night} doubt={doubt} />}
      {places && places.length > 0 && onPickPlace && (
        <section className="panel__places" data-testid="seat-places" aria-label={`Polling places in ${s.name}`}>
          <h3 className="panel__h">Polling places in {s.name}</h3>
          <ul>
            {places.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onPickPlace(o.id)}>{o.name}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {informal !== null && <p className="panel__line" data-testid="panel-informal">Informal {informal.toFixed(1)}%</p>}
      <ProfileSection districtId={s.id} />
      {/* VE-201: a forecast is not a result, so this is the very last line, small and muted, away from the votes. */}
      {FORECAST_BASE && (
        <a
          className="panel__forecast"
          data-testid="panel-forecast"
          href={forecastHref(FORECAST_BASE, s.name)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Polling model forecast for ${seatLabel(s.name)}. A forecast, not results, on another site. Opens in a new tab.`}
        >
          Polling model forecast for {seatLabel(s.name)} ↗
        </a>
      )}
      </div>
    </aside>
  )
}

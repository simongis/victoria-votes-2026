import type { PartyBucket } from '@vic26/schema'
import { PARTY_CODES, type ChangeWords } from '../derive/changeWords'
import type { SeatCardText } from '../derive/seatCard'
import { css, usePalette } from '../theme/theme'
import { onFill } from './map/ink'

const CODE_PARTY = new Map(Object.entries(PARTY_CODES).map(([p, c]) => [c, p as PartyBucket]))

/**
 * VE-328: the Changing hands words ("LIB gain from LAB") with each party code in its party colour, as the card and the
 * panel colour codes elsewhere. Shared so the two say it identically. Nothing for a seat with no figures (the card says so already).
 */
export function ChangeLine({ change }: { change: ChangeWords }) {
  if (change.state === 'none') return null
  return (
    <p className="seatcard__change" data-testid="change-line" data-state={change.state}>
      <CodedText text={change.line} />
    </p>
  )
}

/** A line of words with each party code (LAB, LIB, ON) in its party colour. */
export function CodedText({ text }: { text: string }) {
  const pal = usePalette()
  return (
    <>
      {text.split(/(?<![A-Za-z])(LAB|LIB|NAT|GRN|ON|IND|OTH)(?![A-Za-z])/).map((part, i) => {
        const p = CODE_PARTY.get(part)
        return p ? (
          <b key={i} className="pcode" style={{ color: css(pal.party[p]) }}>
            {part}
          </b>
        ) : (
          part
        )
      })}
    </>
  )
}

/**
 * VE-321: the seat card inside the hover label, after the ABC's seat popup (made simpler by Simon, 29 Nov): name and
 * share counted, a status chip, the top three on first preferences as thin bars, then the VEC's two-candidate split
 * with a 50% tick. No link: a click on the seat opens its panel.
 */
export function SeatCard({ card }: { card: SeatCardText }) {
  const pal = usePalette()
  const fill = (p: PartyBucket) => css(pal.party[p])
  const chip = card.chip
  return (
    <div className="seatcard" data-testid="seat-card">
      <div className="seatcard__head">
        <b className="seatcard__name">{card.name}</b>
        {card.counted && <span className="seatcard__counted">{card.counted}</span>}
      </div>
      {chip ? (
        <span
          className={`seatcard__chip${chip.party ? '' : ' seatcard__chip--doubt'}`}
          data-testid="seat-card-chip"
          style={chip.party ? { background: fill(chip.party), color: onFill(pal.party[chip.party]) } : undefined}
        >
          {chip.text}
        </span>
      ) : (
        <p className="seatcard__muted">{card.empty}</p>
      )}
      {/* VE-348 (ADR 0041): the same words as the panel head, so card and panel agree. */}
      {card.fpLead && (
        <p className="seatcard__muted" data-testid="seat-card-fplead">
          <CodedText text={card.fpLead} />
        </p>
      )}
      {/* ADR 0044 (VE-359): the VEC's pair leaves out the first-preference runner-up; the same line as the panel. */}
      {card.noRunnerUp && <p className="seatcard__muted" data-testid="seat-card-no-runner-up">{card.noRunnerUp}</p>}
      {card.change && <ChangeLine change={card.change} />}
      {card.fp.length > 0 && (
        <ul className="seatcard__fp" aria-label="First preferences">
          {card.fp.map((f) => (
            <li key={f.party}>
              <span className="seatcard__party">{f.name}</span>
              <span className="seatcard__track">
                <span className="seatcard__bar" style={{ width: `${f.width}%`, background: fill(f.party) }} />
              </span>
              <span className="seatcard__pct">{f.pct}</span>
            </li>
          ))}
        </ul>
      )}
      {card.tcp && (
        <div className="seatcard__tcp" data-testid="seat-card-tcp">
          {card.tcpLabel && <p className="seatcard__muted" data-testid="seat-card-tcplabel">{card.tcpLabel}</p>}
          <div className="seatcard__tcpnames">
            <span>
              {card.tcp.aName} <b>{card.tcp.aText}</b>
            </span>
            <span>
              <b>{card.tcp.bText}</b> {card.tcp.bName}
            </span>
          </div>
          <div className="seatcard__split">
            <span style={{ width: `${card.tcp.pctA}%`, background: fill(card.tcp.a) }} />
            <span style={{ width: `${100 - card.tcp.pctA}%`, background: fill(card.tcp.b) }} />
            <i className="seatcard__half" aria-hidden />
          </div>
        </div>
      )}
      {card.lens && <p className="seatcard__muted">{card.lens}</p>}
      {card.lvc?.kind === 'lvc' && card.lvc.base && (
        <p className="seatcard__muted" data-testid="lvc-2022">
          <CodedText text={`2022: ${PARTY_CODES.ALP} ${card.lvc.base.pct}${card.lvc.swing ? ` (${card.lvc.swing.text})` : ''}`} />
        </p>
      )}
      {card.lvc?.kind === 'other' && (
        <p className="seatcard__muted" data-testid="lvc-other">
          <CodedText text={`Not Labor v Coalition: VEC counting ${PARTY_CODES[card.lvc.a]} v ${PARTY_CODES[card.lvc.b]}`} />
        </p>
      )}
    </div>
  )
}

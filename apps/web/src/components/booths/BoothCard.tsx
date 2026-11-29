import type { PartyBucket } from '@vic26/schema'
import type { BoothCardText } from '../../derive/boothCard'
import { css, usePalette } from '../../theme/theme'
import '../../styles/booth-panel.css'

/**
 * VE-330: the polling place card inside the hover label, in the seat card's frame (VE-321) and its classes: the place and
 * its seat with the ballots counted, the top first preferences here as thin bars, then the VEC's two-candidate split here
 * with a 50% tick and one muted swing line. Party codes are in the party colour, as on the panel. No link: a click or tap
 * on the dot opens the place's panel.
 */
export function BoothCard({ card }: { card: BoothCardText }) {
  const pal = usePalette()
  const fill = (p: PartyBucket) => css(pal.party[p])
  return (
    <div className="seatcard boothcard" data-testid="booth-card">
      <div className="seatcard__head">
        <span className="boothcard__title">
          <b className="seatcard__name">{card.name}</b> <span className="seatcard__muted">{card.seat}</span>
        </span>
        {card.votes && <span className="seatcard__counted" data-testid="booth-card-votes">{card.votes}</span>}
      </div>
      {card.note && <p className="seatcard__muted" data-testid="booth-card-note">{card.note}</p>}
      {card.fp.length > 0 && (
        <ul className="seatcard__fp" aria-label="First preferences here">
          {card.fp.map((f) => (
            <li key={f.party}>
              <span className="seatcard__party boothcard__code" style={{ color: fill(f.party) }}>{f.name}</span>
              <span className="seatcard__track">
                <span className="seatcard__bar" style={{ width: `${f.width}%`, background: fill(f.party) }} />
              </span>
              <span className="seatcard__pct">{f.pct}</span>
            </li>
          ))}
        </ul>
      )}
      {card.tcp && (
        <div className="seatcard__tcp" data-testid="booth-card-tcp">
          <div className="seatcard__tcpnames">
            <span>
              <b className="boothcard__code" style={{ color: fill(card.tcp.a) }}>{card.tcp.aName}</b> <b>{card.tcp.aText}</b>
            </span>
            <span>
              <b>{card.tcp.bText}</b> <b className="boothcard__code" style={{ color: fill(card.tcp.b) }}>{card.tcp.bName}</b>
            </span>
          </div>
          <div className="seatcard__split">
            <span style={{ width: `${card.tcp.pctA}%`, background: fill(card.tcp.a) }} />
            <span style={{ width: `${100 - card.tcp.pctA}%`, background: fill(card.tcp.b) }} />
            <i className="seatcard__half" aria-hidden />
          </div>
        </div>
      )}
      {card.swing && <p className="seatcard__muted" data-testid="booth-card-swing">{card.swing}</p>}
    </div>
  )
}

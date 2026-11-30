/**
 * VE-352: the one place that decides which status word a seat gets, so the chip, hover label, screen-reader label and
 * list column cannot drift apart. Wording only: it reads the Seat's existing flags and adds no rule of its own.
 * "In doubt" belongs to a seat with no party leader (ADR 0042, grey on the map); a close seat that has a leader keeps its
 * party colour and reads "Close · <Party> ahead".
 */
import type { PartyBucket } from '@vic26/schema'
import type { Seat } from './seats'

export type SeatStatusKind = 'won' | 'gain' | 'retain' | 'clear' | 'likely' | 'close' | 'ahead' | 'doubt' | 'none'
export interface SeatStatus {
  kind: SeatStatusKind
  party: PartyBucket | null
}

export function seatStatus(s: Seat): SeatStatus {
  if (!s.leader) return { kind: s.wrongPair ? 'doubt' : 'none', party: null }
  const party = s.leader
  if (s.state === 'won') return { kind: 'won', party }
  // A close or doubtful-pair seat is not settled whatever its colour step, as before (VE-293).
  if (s.close || s.pairDoubt) return { kind: 'close', party }
  if (s.state === 'firm') return { kind: s.base === null ? 'clear' : s.base !== party ? 'gain' : 'retain', party }
  return { kind: s.likely ? 'likely' : 'ahead', party }
}

/** The words, with the party named by `name` (the chip uses the short code, labels the full name). */
export function statusText(st: SeatStatus, name: (p: PartyBucket) => string): string {
  const who = st.party ? name(st.party) : ''
  switch (st.kind) {
    case 'won': return `${who} won`
    case 'gain': return `${who} gain`
    case 'retain': return `${who} retain`
    case 'clear': return `${who} clear lead`
    case 'likely': return `${who} likely`
    case 'close': return `Close · ${who} ahead`
    case 'ahead': return `${who} ahead`
    case 'doubt': return 'In doubt'
    case 'none': return 'No figures yet'
  }
}

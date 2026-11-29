import { describe, expect, it } from 'vitest'
import { centreButtons, dotPanel } from './panelInput'

describe('centreButtons (VE-301)', () => {
  const m = (id: number, name: string, districtId: number) => ({ id, name, districtId, isEvc: true })
  const seats = new Map([[1, 'Essendon'], [2, 'Kororoit']])
  it('labels by district when every record has the same name', () => {
    expect(centreButtons([m(1, 'St Albans - EVC 1', 2), m(2, 'St Albans - EVC 1', 1)], seats).map((b) => b.seat)).toEqual(['Kororoit', 'Essendon'])
  })
  it('adds the place name when the names differ', () => {
    expect(centreButtons([m(1, 'Essendon - EVC 2', 1), m(2, 'Strathmore North', 1)], seats).map((b) => b.seat)).toEqual(['Essendon - EVC 2 (Essendon)', 'Strathmore North (Essendon)'])
  })
})

describe('dotPanel (VE-330)', () => {
  const fp = { ALP: 60, LIB: 40, NAT: 0, GRN: 0, ONP: 0, IND: 0, OTH: 0 }
  const data = {
    booths: [{ id: 1, name: 'Hall', districtId: 10, e: 0, n: 0 }],
    evc: [{ id: 2, name: 'Town EVC', districtId: 10, e: 0, n: 0 }],
    byBooth: new Map([[1, [{ at: 100, fp, total: 100, tcpA: 'ALP' as const, tcpPctA: 60 }]]]),
  }
  const seats = new Map([[10, { id: 10, name: 'Alpha', tcp: { a: 'ALP' as const, b: 'LIB' as const, pctA: 55 }, fp: [{ party: 'ALP' as const, votes: 1000, pct: 55 }] }]])
  const ctx = { at: 200, seats, ticks: [], sameElection: false }
  it('gives the figures of the place a dot opens, as the panel reads them', () => {
    expect(dotPanel(data, { pick: 1, seatName: 'Alpha' }, ctx)?.twoCp).toEqual({ a: 'ALP', b: 'LIB', pctA: 60 })
  })
  it('gives none for a centre whose dot adds several seats together, or a place not in the data', () => {
    expect(dotPanel(data, { pick: 2, evc: true, seatName: 'Several seats' }, ctx)).toBeNull()
    expect(dotPanel(data, { pick: 99, seatName: 'Alpha' }, ctx)).toBeNull()
  })
})

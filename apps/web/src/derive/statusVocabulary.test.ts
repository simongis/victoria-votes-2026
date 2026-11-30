import { describe, expect, it } from 'vitest'
import type { Seat } from './seats'
import { seatChip } from './seatCard'
import { hexLabel } from './hexLabel'
import { listRow } from './list'
import { seatStatus, statusText } from './seatStatus'
import { seatLabel, LEAD_STEP_WORDS } from '../views/encoding'

// VE-352: one word per state, the same on the chip, hover label, screen-reader label and list.
const seat = (over: Partial<Seat> = {}): Seat =>
  ({
    id: 1,
    name: 'Melton',
    leader: 'ONP',
    state: 'leading',
    likely: false,
    changing: true,
    close: false,
    pairDoubt: false,
    tcpWithheld: false,
    base: 'ALP',
    tcp: { a: 'ONP', b: 'ALP', pctA: 55 },
    pct: 60,
    fp: [
      { party: 'ONP', votes: 100, pct: 38 },
      { party: 'ALP', votes: 60, pct: 30 },
    ],
    ...over,
  }) as Seat

const CASES: { name: string; over: Partial<Seat>; chip: string; long: string; list: string }[] = [
  { name: 'won', over: { state: 'won', changing: false, base: 'ONP' }, chip: 'ON won', long: 'One Nation won', list: 'Won' },
  { name: 'firm, holder differs', over: { state: 'firm' }, chip: 'ON gain', long: 'One Nation gain', list: 'Gain or retain' },
  { name: 'firm, same holder', over: { state: 'firm', base: 'ONP', changing: false }, chip: 'ON retain', long: 'One Nation retain', list: 'Gain or retain' },
  { name: 'firm, no 2022 holder', over: { state: 'firm', base: null }, chip: 'ON clear lead', long: 'One Nation clear lead', list: 'Gain or retain' },
  { name: 'likely', over: { likely: true }, chip: 'ON likely', long: 'One Nation likely', list: 'Likely' },
  { name: 'early', over: {}, chip: 'ON ahead', long: 'One Nation ahead', list: 'Ahead' },
  { name: 'close on a coloured seat', over: { close: true, likely: true }, chip: 'Close · ON ahead', long: 'Close · One Nation ahead', list: 'Close' },
  { name: 'pairDoubt on a coloured seat', over: { pairDoubt: true }, chip: 'Close · ON ahead', long: 'Close · One Nation ahead', list: 'Close' },
  { name: 'wrong pair, no leader', over: { leader: null, state: 'none', wrongPair: true, fpLeader: 'ONP', tcp: { a: 'ALP', b: 'LIB', pctA: 52 } }, chip: 'In doubt', long: 'In doubt', list: 'In doubt' },
]

describe('one status vocabulary (VE-352)', () => {
  for (const c of CASES) {
    describe(c.name, () => {
      const s = seat(c.over)
      it('chip', () => expect(seatChip(s).text).toBe(c.chip))
      it('hover label leads with the same words', () => expect(hexLabel(s, 'leader', undefined).lead.startsWith(c.long)).toBe(true))
      it('screen reader label carries the same words', () => expect(seatLabel(s).toLowerCase()).toContain(`melton: ${c.long.toLowerCase()}`))
      it('list status', () => expect(listRow(s, undefined).status).toBe(c.list))
      it('shared text', () => expect(statusText(seatStatus(s), (p) => (p === 'ONP' ? 'One Nation' : p))).toBe(c.long))
    })
  }

  it('no figures yet', () => {
    const s = seat({ leader: null, state: 'none', tcp: null, fp: [], pct: null })
    expect(hexLabel(s, 'leader', undefined).lead).toBe('No figures yet')
    expect(seatLabel(s)).toBe('Melton: no figures yet')
    expect(listRow(s, undefined).status).toBe('No figures yet')
  })

  it('a close coloured seat is never "In doubt" anywhere', () => {
    for (const over of [{ close: true }, { pairDoubt: true }, { close: true, state: 'firm' as const }, { tcpWithheld: true, close: true }]) {
      const s = seat(over)
      const all = [seatChip(s).text, hexLabel(s, 'leader', undefined).lead, seatLabel(s), listRow(s, undefined).status]
      for (const t of all) expect(t).not.toMatch(/in doubt/i)
      expect(seatChip(s).party).toBe('ONP')
    }
  })

  it('"In doubt" is produced only for a wrong-pair seat', () => {
    const doubtful = new Set(CASES.filter((c) => c.chip === 'In doubt').map((c) => c.name))
    for (const c of CASES) {
      const text = [seatChip(seat(c.over)).text, listRow(seat(c.over), undefined).status].join('|')
      expect(/in doubt/i.test(text), c.name).toBe(doubtful.has(c.name))
    }
  })

  it('the map key words', () => {
    expect([...LEAD_STEP_WORDS]).toEqual(['Ahead', 'Likely', 'Gain or retain'])
  })
})

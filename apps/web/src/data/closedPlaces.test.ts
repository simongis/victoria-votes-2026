import { describe, expect, it } from 'vitest'
import { CLOSED_PLACES, closedFor, closedWords } from './closedPlaces'

const T26 = Date.UTC(2026, 10, 28)

describe('closedFor', () => {
  it('finds Keysborough Gardens in Mordialloc, ignoring case and punctuation', () => {
    expect(closedFor(15919, 'Keysborough Gardens', T26)?.reason).toBe('flooding')
    expect(closedFor(15919, ' keysborough  gardens ', T26)).not.toBeNull()
  })
  it('does not match another district or another Keysborough place', () => {
    expect(closedFor(15967, 'Keysborough Gardens', T26)).toBeNull()
    expect(closedFor(15919, 'Keysborough Park', T26)).toBeNull()
    expect(closedFor(15919, 'Chapel', T26)).toBeNull()
  })
  it('reads a supplied list', () => {
    expect(closedFor(1, 'X', T26, [{ districtId: 1, name: 'x', when: 'all-day', reason: 'fire', redirect: { name: 'Y', label: 'Y' } }])?.reason).toBe('fire')
    expect(CLOSED_PLACES.length).toBeGreaterThan(0)
  })
  it('finds nothing in 2022 data, whose Keysborough Gardens was open', () => {
    expect(closedFor(15919, 'Keysborough Gardens', Date.UTC(2022, 10, 26))).toBeNull()
  })
  it('words the panel line', () => {
    expect(closedWords(closedFor(15919, 'Keysborough Gardens', T26)!)).toBe('Closed today (flooding). Votes are counted at Chapel (Sirius College).')
  })
})

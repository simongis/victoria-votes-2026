import { describe, expect, it } from 'vitest'
import { bucketLeadNote, bucketRowNames, fpDisclosureLabel, heldLine, informalShare, nightLabels, nightSides, replayNote, swingLine, votesRounded } from './panel'

describe('informalShare', () => {
  it('is informal votes as a share of all votes cast', () => {
    expect(informalShare(410, 10_000)).toBeCloseTo(4.1, 5)
  })
  it('is null with no total or no informal figure', () => {
    expect(informalShare(null, 1000)).toBeNull()
    expect(informalShare(10, null)).toBeNull()
    expect(informalShare(10, 0)).toBeNull()
  })
})

describe('fpDisclosureLabel', () => {
  it('counts the candidates, singular and plural', () => {
    expect(fpDisclosureLabel(6)).toBe('First preferences, 6 candidates')
    expect(fpDisclosureLabel(1)).toBe('First preferences, 1 candidate')
  })
  it('drops the count when none are known', () => {
    expect(fpDisclosureLabel(0)).toBe('First preferences')
  })
})

describe('swingLine', () => {
  it('says which way and since when', () => {
    expect(swingLine(2.4, '2022')).toBe('2.4% swing to Labor since 2022')
    expect(swingLine(-1.26, '2025 by-election')).toBe('1.3% swing from Labor since 2025 by-election')
  })
  it('says no swing when it rounds to zero', () => {
    expect(swingLine(0.02, '2022')).toBe('No swing since 2022')
  })
  it('is null when the swing is withheld', () => {
    expect(swingLine(null, '2022')).toBeNull()
  })
})

describe('votesRounded (VE-109)', () => {
  it('rounds to the nearest 100 under 10,000 and the nearest 1,000 above', () => {
    expect(votesRounded(5650)).toBe(5700)
    expect(votesRounded(25_812)).toBe(26_000)
    expect(votesRounded(9_949)).toBe(9_900)
    expect(votesRounded(10_400)).toBe(10_000)
    expect(votesRounded(0)).toBe(0)
  })
})

describe('heldLine (VE-129, FB-145)', () => {
  it('names the 2022 holder as a short line for the top of the panel', () => {
    expect(heldLine('Labor', '2022')).toBe('Held by Labor (2022)')
    expect(heldLine('Liberal', '2025 by-election')).toBe('Held by Liberal (2025 by-election)')
  })
  it('says new seat when there was no holder', () => {
    expect(heldLine(null, '2022')).toBe('New seat')
  })
})

describe('nightSides', () => {
  it('words the two halves of the night line by the holder', () => {
    expect(nightSides('Labor')).toEqual({ above: 'Labor ahead', below: 'Labor behind' })
    expect(nightSides(null)).toEqual({ above: 'Holder ahead', below: 'Holder behind' })
  })
})

// VE-226 (finding 13): replay only. Narracan's 2022 contest was postponed after a candidate died; the supplementary
// election was in January 2023, so the 2022 feed has no Narracan votes.
describe('replayNote', () => {
  it('explains Narracan on the 2022 replay', () => {
    expect(replayNote('Replay', 'NARRACAN_SUPP_2023')).toBe('Postponed in 2022: Narracan voted at a supplementary election in January 2023, so this replay has no figures for it.')
  })
  it('says nothing on live or trial data, or for any other seat', () => {
    expect(replayNote(null, 'NARRACAN_SUPP_2023')).toBeNull()
    expect(replayNote('Trial', 'NARRACAN_SUPP_2023')).toBeNull()
    expect(replayNote('Replay', 'SE2022')).toBeNull()
  })
})

describe('first preferences by party bucket (VE-254, F3)', () => {
  it('names the grouped buckets as groups, never as one candidate', () => {
    expect(bucketRowNames('OTH')).toEqual({ name: 'Other parties', partyText: 'all candidates added together' })
    expect(bucketRowNames('IND')).toEqual({ name: 'Independents', partyText: 'all candidates added together' })
    expect(bucketRowNames('GRN')).toEqual({ name: 'Greens', partyText: null })
  })
  it('explains a leader who is not top of the rows: the lead is one candidate, the rows are totals', () => {
    const rows = [{ party: 'OTH' as const }, { party: 'IND' as const }, { party: 'GRN' as const }]
    expect(bucketLeadNote('GRN', rows)).toBe('The Greens candidate has the most votes of any single candidate. Other parties and Independents each add their candidates together.')
  })
  it('says nothing when the leader tops the rows, or there is no leader', () => {
    expect(bucketLeadNote('OTH', [{ party: 'OTH' }, { party: 'GRN' }])).toBeNull()
    expect(bucketLeadNote(null, [{ party: 'OTH' }])).toBeNull()
  })
  it('does not mention a group that is not above the leader', () => {
    expect(bucketLeadNote('ALP', [{ party: 'IND' }, { party: 'ALP' }, { party: 'OTH' }])).toBe('The Labor candidate has the most votes of any single candidate. Independents add their candidates together.')
  })
})

describe('nightLabels (VE-324)', () => {
  it('keeps the holder wording and heading for a seat whose pair is not in doubt', () => {
    expect(nightLabels({ holder: 'Labor', pair: null })).toEqual({ heading: 'Lead through the night', above: 'Labor ahead', below: 'Labor behind' })
  })
  it("names the VEC's counted pair when it is in doubt, so the labels do not contradict the headline (Cranbourne)", () => {
    expect(nightLabels({ holder: 'Labor', pair: { a: 'Labor', b: 'One Nation' } })).toEqual({
      heading: "VEC's count: Labor v One Nation",
      above: 'Labor ahead',
      below: 'One Nation ahead',
    })
  })
  it('puts the holder above the line when it is the second party of the pair', () => {
    expect(nightLabels({ holder: 'Labor', pair: { a: 'Liberal', b: 'Labor' } })).toMatchObject({ above: 'Labor ahead', below: 'Liberal ahead' })
  })
  it('puts the pair leader above the line when there is no holder', () => {
    expect(nightLabels({ holder: null, pair: { a: 'Greens', b: 'Labor' } })).toMatchObject({ above: 'Greens ahead', below: 'Labor ahead' })
  })
})

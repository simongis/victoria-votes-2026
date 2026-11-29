import { describe, expect, it } from 'vitest'
import { canonicalLens, LENS_PARAM_KEYS, partyFromSearch, strongestFromSearch, withLensParam, withoutLensParams } from './lensParams'

describe('canonicalLens (VE-331)', () => {
  it('keeps one-nation as the lens id and accepts strongest as an alias', () => {
    expect(canonicalLens('strongest')).toBe('one-nation')
    expect(canonicalLens('one-nation')).toBe('one-nation')
    expect(canonicalLens('arrows')).toBe('arrows')
  })
})

describe('Strongest lens choices in the URL (VE-331)', () => {
  it('defaults to One Nation, Vote share and the first sort when the URL says nothing', () => {
    expect(strongestFromSearch('?explore=one-nation')).toEqual({ party: 'ONP', measure: 'share', sort: 'year12' })
  })
  it('reads a party, case-insensitively', () => {
    expect(partyFromSearch('?explore=strongest&party=VS')).toBe('VS')
    expect(partyFromSearch('?party=grn')).toBe('GRN')
    expect(partyFromSearch('?party=ALP')).toBe('ALP')
  })
  it('falls back to the default for an unknown party or measure', () => {
    expect(partyFromSearch('?party=XYZ')).toBe('ONP')
    expect(strongestFromSearch('?measure=nonsense&sort=nope&party=')).toEqual({ party: 'ONP', measure: 'share', sort: 'year12' })
  })
  it('reads the measure and the Seat profile sort', () => {
    expect(strongestFromSearch('?party=GRN&measure=profile&sort=density')).toEqual({ party: 'GRN', measure: 'profile', sort: 'density' })
    expect(strongestFromSearch('?measure=flow').measure).toBe('flow')
  })
})

describe('writing lens params (VE-331)', () => {
  it('sets a param and keeps every other', () => {
    expect(withLensParam('?explore=one-nation&now=latest', 'party', 'GRN')).toBe('?explore=one-nation&now=latest&party=GRN')
  })
  it('omits a default by passing null', () => {
    expect(withLensParam('?explore=one-nation&party=GRN', 'party', null)).toBe('?explore=one-nation')
    expect(withLensParam('', 'party', null)).toBe('')
  })
  it('strips every lens param and nothing else', () => {
    expect(LENS_PARAM_KEYS).toEqual(['party', 'measure', 'sort'])
    expect(withoutLensParams('?explore=one-nation&party=VS&measure=flow&sort=density&shape=hex')).toBe('?explore=one-nation&shape=hex')
  })
})

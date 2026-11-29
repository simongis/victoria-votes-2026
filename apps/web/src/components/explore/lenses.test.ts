import { afterEach, describe, expect, it, vi } from 'vitest'
import { LENSES, lensStartMode } from './lenses'

const lens = (id: string) => LENSES.find((l) => l.id === id)
const screen = (phone: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: phone }))

describe('lensStartMode (VE-235, VE-341)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('opens the swing arrows on the ranked list on a phone, and on Hex elsewhere', () => {
    screen(true)
    expect(lensStartMode(lens('arrows'))).toBe('strip')
    screen(false)
    expect(lensStartMode(lens('arrows'))).toBe('hex')
  })

  it('keeps Hex as the phone shape for lenses with no phone shape of their own', () => {
    screen(true)
    expect(lensStartMode(lens('counted'))).toBe('hex')
    screen(false)
    expect(lensStartMode(lens('counted'))).toBe('map')
  })
})

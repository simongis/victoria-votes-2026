import { DEFAULT_PARTY, PARTY_OPTIONS, type LensParty } from '../derive/oneNation'

/**
 * VE-331: the More ways lens choices live in the URL, so a shared link shows what the sharer saw. This file holds the pure
 * parse and write helpers; the lens reads them on open and writes with replaceState as choices change. Defaults are left
 * out of the URL, and an unknown value falls back to the default.
 *
 * Strongest ("Where is each party strongest?"):
 *   party   ALP | COA | GRN | ONP | IND | VS     (default ONP)
 *   measure share | profile | flow                (default share = Vote share; profile = Seat profile; flow = Other votes)
 *   sort    year12 | trades | density             (the Seat profile chips; default year12)
 */
export const LENS_PARAM_KEYS = ['party', 'measure', 'sort'] as const

/** The lens id stays `one-nation` (specs and cards key on it); `strongest` is the plain name for links and is accepted as an alias. */
export function canonicalLens(id: string): string {
  return id === 'strongest' ? 'one-nation' : id
}

export type StrongestMeasure = 'share' | 'profile' | 'flow'
export type StrongestSort = 'year12' | 'trades' | 'density'
export const SORTS: readonly StrongestSort[] = ['year12', 'trades', 'density']
const MEASURES_URL: readonly StrongestMeasure[] = ['share', 'profile', 'flow']

export interface StrongestChoices {
  party: LensParty
  measure: StrongestMeasure
  sort: StrongestSort
}

export function partyFromSearch(search: string): LensParty {
  const v = new URLSearchParams(search).get('party')?.toUpperCase()
  return PARTY_OPTIONS.find((o) => o.id === v)?.id ?? DEFAULT_PARTY
}

export function strongestFromSearch(search: string): StrongestChoices {
  const q = new URLSearchParams(search)
  const measure = q.get('measure')
  const sort = q.get('sort')
  return {
    party: partyFromSearch(search),
    measure: MEASURES_URL.find((m) => m === measure) ?? 'share',
    sort: SORTS.find((s) => s === sort) ?? 'year12',
  }
}

/** The query string with one param set, or removed when `value` is null (a default). Keeps every other param. Returns '' or '?...'. */
export function withLensParam(search: string, key: (typeof LENS_PARAM_KEYS)[number], value: string | null): string {
  const q = new URLSearchParams(search)
  if (value === null) q.delete(key)
  else q.set(key, value)
  const out = q.toString()
  return out ? `?${out}` : ''
}

/** The query string without any lens choice: used when the lens closes or another lens opens. */
export function withoutLensParams(search: string): string {
  const q = new URLSearchParams(search)
  for (const k of LENS_PARAM_KEYS) q.delete(k)
  const out = q.toString()
  return out ? `?${out}` : ''
}

/** Write one lens choice to the address bar without adding a history entry (the same as App's ?explore= write). */
export function writeLensParam(key: (typeof LENS_PARAM_KEYS)[number], value: string | null): void {
  const next = withLensParam(location.search, key, value)
  if (next !== location.search) history.replaceState(null, '', `${location.pathname}${next}${location.hash}`)
}

import { LAYERS } from '@vic26/schema'

/**
 * The live AGOL view returns schema boolean fields as numbers (tcp_withheld = 1/0), but the app's checks are strict
 * (`=== true`), so a withheld seat read as "LIB ahead" instead of In doubt. Coerce once, at the data boundary, every field
 * the schema types as bool. Reject unexpected values rather than turning a string such as "0" into true.
 */
const BOOL_FIELDS = new Map<number, readonly string[]>(
  Object.values(LAYERS).map((l) => [l.id, l.fields.filter((f) => f.type === 'bool').map((f) => f.name)]),
)

export function coerceBooleans<A extends object>(layerId: number, attrs: A): A {
  const names = BOOL_FIELDS.get(layerId)
  if (!names || names.length === 0 || !attrs) return attrs
  const out = Object.fromEntries(Object.entries(attrs))
  for (const n of names) {
    const v = out[n]
    if (v === undefined || v === null) continue
    if (v !== 0 && v !== 1 && v !== false && v !== true) throw new Error(`layer ${layerId}: invalid boolean ${n}`)
    out[n] = v === 1 || v === true
  }
  return out as A
}

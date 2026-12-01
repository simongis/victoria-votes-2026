import { describe, expect, it } from 'vitest'
import { LAYERS } from '@vic26/schema'
import { createAgolSource } from './agolSource'
import { coerceBooleans } from './agolBooleans'
import { seatFromHistory } from '../derive/seats'

const URL_ = 'https://example.test/FeatureServer'

describe('coerceBooleans: the live view sends boolean fields as 1/0', () => {
  it('turns 1/0 into true/false, keeps null, and leaves other fields alone', () => {
    const out = coerceBooleans(LAYERS.district_history.id, { tcp_withheld: 1, changed_hands: 0, declared: null, fp_total: 1, status: 'counting' })
    expect(out).toEqual({ tcp_withheld: true, changed_hands: false, declared: null, fp_total: 1, status: 'counting' })
  })

  it('covers every bool field the schema declares, on every layer', () => {
    for (const layer of Object.values(LAYERS)) {
      for (const f of layer.fields.filter((x) => x.type === 'bool')) {
        expect(coerceBooleans(layer.id, { [f.name]: 1 })[f.name], `${layer.id}.${f.name}`).toBe(true)
        expect(coerceBooleans(layer.id, { [f.name]: 0 })[f.name], `${layer.id}.${f.name}`).toBe(false)
      }
    }
  })

  it('rejects invalid boolean values instead of mistaking them for true', () => {
    expect(() => coerceBooleans(LAYERS.district_history.id, { tcp_withheld: '0' })).toThrow(/tcp_withheld/)
    expect(() => coerceBooleans(LAYERS.district_history.id, { tcp_withheld: 2 })).toThrow(/tcp_withheld/)
  })

  it('normalises the first fast-loading district result before deriving the seat', async () => {
    const row = { snapshot_id: 's1', district_id: 1, fp_total: 20_000, pct_counted: 40, lead_party: 'LIB', tcp_party_a: null, tcp_party_b: null, tcp_pct_a: null, tcp_withheld: 1, status: 'counting' }
    const fetchJson = async <T,>(href: string): Promise<T> => {
      const url = new URL(href)
      const layer = url.pathname.split('/').at(-2)
      if (layer === '7') return { features: [{ attributes: { state: 'live', snapshot_id: 's1', snapshot_at: 1000 } }] } as T
      if (layer === '0' && url.searchParams.get('f') === 'geojson') return { type: 'FeatureCollection', features: [{ properties: { district_id: 1, district_name: 'Ivanhoe', enrolment: 30_000, base_winner_party: 'ALP' } }] } as T
      if (layer === '1') return { type: 'FeatureCollection', features: [] } as T
      if (layer === '0') return { features: [{ attributes: row }] } as T
      throw new Error(`HTTP 400 ${layer}`)
    }
    const src = createAgolSource({ url: URL_, fetchJson })
    if (!src.latest) throw new Error('AGOL source has no latest method')
    const latest = await src.latest()
    const seat = seatFromHistory(latest!.rows[0]![0]!, (await src.statics()).districtById.get(1)!)
    expect(seat.leader).toBeNull()
    expect(seat.inDoubt).toBe(true)
  })

  it('a withheld seat read as 1 from history is in doubt with no leader (ADR 0042 point 4)', async () => {
    const hist = { snapshot_id: 's1', snapshot_at: 1000, district_id: 1, fp_total: 20_000, pct_counted: 40, lead_party: 'LIB', tcp_party_a: null, tcp_party_b: null, tcp_pct_a: null, tcp_withheld: 1, changed_hands: 0, status: 'counting' }
    const fetchJson = async <T,>(href: string): Promise<T> => {
      const layer = new URL(href).pathname.split('/').at(-2)
      if (new URL(href).pathname.endsWith('/5')) return { fields: Object.keys(hist).map((name) => ({ name })) } as T
      if (layer === '7') return { features: [{ attributes: { state: 'live', snapshot_id: 's1', snapshot_at: 1000 } }] } as T
      if (layer === '0' && new URL(href).searchParams.get('f') === 'geojson') return { type: 'FeatureCollection', features: [{ properties: { district_id: 1, district_name: 'Ivanhoe', enrolment: 30_000, base_winner_party: 'ALP' } }] } as T
      if (layer === '1') return { type: 'FeatureCollection', features: [] } as T
      if (layer === '0') return { features: [{ attributes: { district_id: 1, elected_party: null } }] } as T
      if (layer === '5') return { features: [{ attributes: hist }] } as T
      throw new Error(`HTTP 400 ${layer}`)
    }
    const src = createAgolSource({ url: URL_, fetchJson })
    await src.status()
    const tl = await src.timeline()
    const row = tl.rows[0]![0]!
    expect(row.tcp_withheld).toBe(true)
    const st = (await src.statics()).districtById.get(1)!
    const seat = seatFromHistory(row, st)
    expect(seat.leader).toBeNull()
    expect(seat.inDoubt).toBe(true)
  })
})

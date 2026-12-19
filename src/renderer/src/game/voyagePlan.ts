// Prépare un trajet scripté d'une carte à l'autre : charge les cartes reliées utiles, puis calcule l'arrivée (shared/sailPath).
import { planVoyage, type MapGeo, type VoyagePlan } from '@shared/sailPath'
import { getMapCached } from './neighbors'
import type { VoyageReq } from './voyage'

export async function planVoyagePath(from: { group: number; index: number }, v: VoyageReq): Promise<VoyagePlan | null> {
  const geos = new Map<string, MapGeo | null>()
  for (let round = 0; round < 10; round++) {
    const missing: [number, number][] = []
    const geo = (g: number, i: number): MapGeo | undefined => {
      const k = `${g}-${i}`
      const have = geos.get(k)
      if (have === undefined) {
        if (!missing.some(([a, b]) => a === g && b === i)) missing.push([g, i])
        return undefined
      }
      return have ?? undefined
    }
    const plan = planVoyage(from, v.player, v.boat, geo)
    if (plan || missing.length === 0) return plan
    await Promise.all(
      missing.map(async ([g, i]) => {
        const r = await getMapCached(g, i)
        geos.set(`${g}-${i}`, r.status === 'ok' ? { width: r.map.width, height: r.map.height, connections: r.map.connections } : null)
      })
    )
  }
  return null
}

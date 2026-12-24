// Plants de baies d'une partie de Platine : création (partie neuve ou ancienne), mise à l'heure et actions du script.
// Sans lecture ni écriture de la sauvegarde (main/sinnohBerries s'en charge).
import { BERRY_ASK, berryOfDs, dsOfBerry, dsOfMulch, emptyPatch, harvestPatch, initialBerries, mulchOfDs, mulchPatch, plantBerry, seePatch, soilOf, syncBerries, waterPatch, type BerryPatch, type GrowthOf, type SinnohBerrySave } from '@shared/sinnohBerries'
import { itemFromDs } from '@shared/sinnohItems'
import type { SaveData } from '@shared/mon'
import { berryStarts, readBerryData } from './nds/gen4/gen4Berries'
import type { NdsRom } from './nds/ndsRom'

export const growthOf = (rom: NdsRom): GrowthOf => {
  const data = readBerryData(rom)
  return (berry) => data[berry - 1]
}

/** Plants à l'heure `now`, créés dans la partie au besoin ; vrai = à sauvegarder. */
export function berriesAt(rom: NdsRom, save: SaveData, now: number): { state: SinnohBerrySave; changed: boolean } {
  const growth = growthOf(rom)
  if (save.sinnohBerries) return { state: save.sinnohBerries, changed: syncBerries(save.sinnohBerries, now, growth) }
  save.sinnohBerries = initialBerries(berryStarts(rom), new Set(save.story?.flags ?? []), growth, now)
  return { state: save.sinnohBerries, changed: true }
}

/** Une action du script sur le plant `patch`. Rend la valeur lue (1 pour une action faite). */
export function berryAction(rom: NdsRom, save: SaveData, now: number, action: number, patch: number, value: number): { value: number; changed: boolean } {
  const { state, changed } = berriesAt(rom, save, now)
  if (action === BERRY_ASK.hasBerry) {
    const has = Object.entries(save.items).some(([k, n]) => n > 0 && berryKeys.has(k))
    return { value: has ? 1 : 0, changed }
  }
  if (!(patch >= 0)) return { value: 0, changed }
  const p: BerryPatch = state.patches[patch] ?? emptyPatch()
  const done = (ok: boolean): { value: number; changed: boolean } => {
    if (ok) state.patches[patch] = p
    return { value: ok ? 1 : 0, changed: changed || ok }
  }
  const read = (v: number): { value: number; changed: boolean } => ({ value: v, changed })
  switch (action) {
    case BERRY_ASK.stage: {
      // on lui parle : il est vu, il pousse
      const seen = seePatch(p)
      return { value: p.stage, changed: changed || seen }
    }
    case BERRY_ASK.item: return read(dsOfBerry(p.berry))
    case BERRY_ASK.mulchItem: return read(dsOfMulch(p.mulch))
    case BERRY_ASK.soil: return read(soilOf(p))
    case BERRY_ASK.yield: return read(p.yield)
    case BERRY_ASK.mulch: return done(mulchPatch(p, mulchOfDs(value)))
    case BERRY_ASK.plant: return done(plantBerry(p, berryOfDs(value), growthOf(rom)))
    case BERRY_ASK.water: return done(waterPatch(p))
    case BERRY_ASK.harvest: {
      const got = harvestPatch(p)
      if (got) {
        const key = `item:${itemFromDs(dsOfBerry(got.berry))}`
        save.items[key] = (save.items[key] ?? 0) + got.qty
      }
      return done(!!got)
    }
  }
  return read(0)
}

const berryKeys = new Set(Array.from({ length: 64 }, (_, i) => `item:${itemFromDs(dsOfBerry(i + 1))}`))

/** Les plants demandés par la carte : `seen` sont à l'écran (ils se mettent à pousser). */
export function seeBerries(rom: NdsRom, save: SaveData, now: number, seen: number[]): { patches: Record<number, { berry: number; stage: number; soil: number }>; changed: boolean } {
  const { state, changed: moved } = berriesAt(rom, save, now)
  let changed = moved
  for (const id of seen) if (state.patches[id] && seePatch(state.patches[id])) changed = true
  const patches: Record<number, { berry: number; stage: number; soil: number }> = {}
  for (const [id, p] of Object.entries(state.patches)) if (p.stage) patches[Number(id)] = { berry: p.berry, stage: p.stage, soil: soilOf(p) }
  return { patches, changed }
}

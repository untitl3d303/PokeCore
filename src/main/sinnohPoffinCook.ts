// Cuisson des Poffins côté jeu : la partie fait autorité. La baie quitte le Sac quand la cuisson commence, et le
// Poffin ne s'obtient qu'une fois par baie ainsi prise.
import { cookPoffin, addPoffins, poffinLevel, POFFIN_MAX, type CookBerry } from '@shared/sinnohPoffin'
import type { CookDone, CookOpen, PoffinAsk } from '@shared/sinnohPoffinBox'
import { BERRY_COUNT, FIRST_BERRY_DS } from '@shared/sinnohBerries'
import { itemFromDs, itemToDs } from '@shared/sinnohItems'
import type { SaveData } from '@shared/mon'
import { loadSave, writeSave } from './saveStore'
import { readBerryData } from './nds/gen4/gen4Berries'
import { cookArt, cookTexts } from './nds/gen4/gen4PoffinCookGfx'
import { poffinArt } from './nds/gen4/gen4PoffinGfx'
import type { NdsRom } from './nds/ndsRom'

type Ask = Extract<PoffinAsk, { kind: `cook${string}` }>

let pot: CookBerry | null = null // baie en train de cuire (perdue si la fenêtre se ferme)

const count = (save: SaveData, ds: number): number => save.items[`item:${itemFromDs(ds)}`] ?? 0
export const anyBerry = (save: SaveData): boolean => Array.from({ length: BERRY_COUNT }, (_, i) => count(save, FIRST_BERRY_DS + i)).some((n) => n > 0)

/** Prend la baie (numéro d'objet du Sac) : faux si ce n'en est pas une, s'il n'y en a plus ou si la boîte est pleine. */
export function startCook(rom: NdsRom, save: SaveData, item: number): boolean {
  pot = null
  const ds = itemToDs(item)
  const rank = ds - FIRST_BERRY_DS
  const key = `item:${item}`
  if (rank < 0 || rank >= BERRY_COUNT || (save.items[key] ?? 0) < 1 || (save.sinnohPoffins?.length ?? 0) >= POFFIN_MAX) return false
  const data = readBerryData(rom)[rank]
  if (--save.items[key] <= 0) delete save.items[key]
  pot = { id: rank, flavors: data.flavors, smoothness: data.smoothness }
  return true
}

/** Poffin de la baie en cours, rangé dans la boîte ; null sans baie prise. */
export function endCook(save: SaveData, run: { frames: number; burns: number; spills: number }, rng: () => number = Math.random): CookDone | null {
  if (!pot || !(run.frames >= 1) || !(run.burns >= 0) || !(run.spills >= 0)) return null
  const { poffin, count: n } = cookPoffin([pot], { frames: Math.floor(run.frames), burns: Math.floor(run.burns), spills: Math.floor(run.spills) }, rng)
  pot = null
  const box = (save.sinnohPoffins ??= [])
  const stored = addPoffins(box, poffin, n)
  return { poffin, level: poffinLevel(poffin), stored, full: box.length >= POFFIN_MAX, berries: anyBerry(save) }
}

export async function poffinCook(rom: NdsRom, ask: Ask): Promise<CookOpen | CookDone | boolean | null> {
  const save = await loadSave()
  if (ask.kind === 'cookOpen') {
    pot = null
    const t = cookTexts(rom)
    if ((save.sinnohPoffins?.length ?? 0) >= POFFIN_MAX) return { ok: false, message: t.full }
    if (!anyBerry(save)) return { ok: false, message: t.noBerry }
    const box = poffinArt(rom)
    return { ok: true, art: cookArt(rom), poffins: box.poffins, names: box.names, player: save.trainerName || '' }
  }
  if (ask.kind === 'cookStart') {
    if (!startCook(rom, save, ask.berry)) return false
    await writeSave(save)
    return true
  }
  const done = endCook(save, ask)
  if (done) await writeSave(save)
  return done
}

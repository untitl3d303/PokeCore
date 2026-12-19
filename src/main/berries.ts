// Arbres à baies (Émeraude) : état dans la sauvegarde, croissance en temps réel, specials des arbres (shared/berryTree.ts).
import type { SpecialResult } from '@shared/daycare'
import { tr } from '@shared/lang/tr'
import {
  BAG_POCKET_BERRIES, BERRY_COUNT, berryCountText, BERRY_SPECIALS, EM_BERRY_CHOOSE, EM_BERRY_COUNT_STRING, EM_BERRY_DATA, EM_BERRY_NAME, EM_BERRY_PICK, EM_BERRY_PLANT, EM_BERRY_REMOVE, EM_BERRY_WATER,
  EM_PLAYER_HAS_BERRIES, FIRST_BERRY_ITEM, LAST_BERRY_ITEM, STAGE, VAR_ITEM_ID, berryOfItem, emptyTree, itemOfBerry, plant, seedTrees, syncTrees, viewOf, water, wateredCount,
  type BerryInfo, type BerrySave, type TreesView
} from '@shared/berryTree'
import type { SaveData } from '@shared/mon'
import type { BerryRom } from './gbaBerries'
import { berrySource } from './berryStore'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'

export interface BerryView {
  sheets: Record<number, string> // baie (1 à 43) -> PNG en base64 (9 images de 16 x 32)
  trees: TreesView
}

const sheetCache = new WeakMap<BerryRom, Record<number, string>>()

// Lectures de la ROM faites d'avance (une fois) : le 1er passage d'une carte à arbres ne fige plus le jeu.
let warmed = false
export function warmBerries(): void {
  if (warmed) return
  warmed = true
  setTimeout(() => void berrySource().catch(() => null), 4000)
}

// État à jour : arbres de départ à la 1re lecture, puis temps écoulé depuis la dernière mise à jour
async function freshState(save: SaveData, rom: BerryRom, seeds: { tree: number; berry: number; stage: number }[], now: number): Promise<{ state: BerrySave; changed: boolean }> {
  const infoOf = (b: number): BerryInfo => rom.infos[Math.max(1, Math.min(BERRY_COUNT, b)) - 1]
  let changed = false
  if (!save.berries) {
    save.berries = { trees: seedTrees(seeds, infoOf, Math.random), at: now }
    changed = true
  }
  if (syncTrees(save.berries, now, infoOf, Math.random)) changed = true
  return { state: save.berries, changed }
}

export async function berryView(now = Date.now()): Promise<BerryView | null> {
  const src = await berrySource()
  if (!src) return null
  const save = await loadSave()
  const { state, changed } = await freshState(save, src.rom, src.seeds, now)
  if (changed) await writeSave(save)
  let sheets = sheetCache.get(src.rom)
  if (!sheets) {
    sheets = {}
    src.rom.sheets.forEach((png, i) => (sheets![i + 1] = png.toString('base64')))
    sheetCache.set(src.rom, sheets)
  }
  return { sheets, trees: viewOf(state) }
}

// Arrosoir utilisé depuis le Sac devant l'arbre `tree` (null = pas d'arbre en face)
export async function waterFromBag(tree: number | null, now = Date.now()): Promise<{ ok: boolean; message: string }> {
  if (tree === null) return { ok: false, message: tr("Il n'y a rien à arroser ici.", 'There is nothing to water here.') }
  const src = await berrySource()
  if (!src) return { ok: false, message: '' }
  const save = await loadSave()
  const { state } = await freshState(save, src.rom, src.seeds, now)
  const t = state.trees[tree] ?? emptyTree()
  if (!t.berry) return { ok: false, message: tr("Il n'y a rien à arroser ici.", 'There is nothing to water here.') }
  if (!water(t)) return { ok: false, message: tr("L'arbre n'a pas besoin d'eau.", "The tree doesn't need water.") }
  await writeSave(save)
  return { ok: true, message: tr("L'arbre est arrosé.", 'The tree is watered.') }
}

const berriesInBag = (save: SaveData): { item: number; count: number }[] => {
  const out: { item: number; count: number }[] = []
  for (let item = FIRST_BERRY_ITEM; item <= LAST_BERRY_ITEM; item++) {
    const count = save.items[itemKey(item)] ?? 0
    if (count > 0) out.push({ item, count })
  }
  return out
}

// v8004 = numéro de l'arbre (champ de l'objet), v8005 = objet à planter (VAR_ITEM_ID) ; null = pas un special de baies
export async function berrySpecial(id: number, tree: number, item: number, now = Date.now()): Promise<SpecialResult | null> {
  if (!BERRY_SPECIALS.includes(id)) return null
  const src = await berrySource()
  const save = await loadSave()
  if (!src) return { result: 0 }
  const { rom } = src
  const { state } = await freshState(save, rom, src.seeds, now)
  const t = state.trees[tree] ?? emptyTree()
  const info = (b: number): BerryInfo => rom.infos[Math.max(1, Math.min(BERRY_COUNT, b)) - 1]
  const countText = (): string => berryCountText(info(t.berry).name, t.yield < 2 ? rom.oneWord : rom.manyWord, rom.wordFirst)
  const done = async (r: SpecialResult): Promise<SpecialResult> => {
    await writeSave(save)
    return r
  }
  switch (id) {
    case EM_BERRY_DATA: {
      if (t.berry) t.stop = false // le joueur a vu l'arbre : la croissance repart
      const vars = { 0x8004: t.stage, 0x8005: wateredCount(t), 0x8006: t.yield }
      return done({ result: 0, vars, ...(t.berry ? { str: { 0: countText() } } : {}) })
    }
    case EM_BERRY_NAME:
      return { result: 0, str: { 0: t.berry ? info(t.berry).name : '' } }
    case EM_BERRY_COUNT_STRING:
      return { result: 0, str: { 0: t.berry ? countText() : '' } }
    case EM_PLAYER_HAS_BERRIES:
      return { result: berriesInBag(save).length > 0 ? 1 : 0 }
    case EM_BERRY_CHOOSE: {
      // comme Bag_ChooseBerry : le vrai Sac s'ouvre sur la poche des baies (5 = numéro de poche de Rouge Feu, voir normalizePockets)
      return { result: 0, vars: { [VAR_ITEM_ID]: 0 }, bag: { pocket: BAG_POCKET_BERRIES, cancel: 0, target: VAR_ITEM_ID } }
    }
    case EM_BERRY_PLANT: {
      const berry = berryOfItem(item)
      state.trees[tree] = plant(berry, STAGE.planted, info(berry), true, Math.random)
      const p = state.trees[tree]
      return done({ result: 0, vars: { 0x8004: p.stage, 0x8005: 0, 0x8006: 0 }, str: { 0: berryCountText(info(berry).name, rom.oneWord, rom.wordFirst) } })
    }
    case EM_BERRY_PICK: {
      if (!t.berry || t.stage !== STAGE.berries) return { result: 0, vars: { 0x8004: 0 } }
      const k = itemKey(itemOfBerry(t.berry))
      save.items[k] = (save.items[k] ?? 0) + t.yield
      return done({ result: 1, vars: { 0x8004: 1 } })
    }
    case EM_BERRY_REMOVE:
      state.trees[tree] = emptyTree()
      return done({ result: 0 })
    case EM_BERRY_WATER:
      return done({ result: water(t) ? 1 : 0 })
    default:
      return null
  }
}

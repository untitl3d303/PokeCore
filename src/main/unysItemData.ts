// Objets propres à Unys (numéros du Sac 0x2000 + numéro de la ROM, shared/unysItems) : attaque d'une CT/CS, effets de
// soin lus dans la fiche de l'objet, plumes de points d'effort, et icône de n'importe quel objet depuis la ROM Blanc 2.
import { ITEM_EFFECTS } from '@shared/itemUse'
import { STAT_IDS, type StoredMon } from '@shared/mon'
import { isUnysItem, itemFromUnys, itemToUnys, UNYS_ITEM_COUNT } from '@shared/unysItems'
import { gen5Machine, readGen5Items } from './nds/gen5/gen5Items'
import { unysItemIconImage } from './nds/gen5/gen5ItemIcons'
import type { NdsRom } from './nds/ndsRom'
import { dsPng } from './nds/dsSprites'
import { unysRom } from './unysData'

type Stat = (typeof STAT_IDS)[number]

/** Plumes : un point d'effort dans la stat ; numéro du Sac -> stat. Rempli à la lecture de la ROM. */
export const UNYS_WINGS: Record<number, Stat> = {}

/** Ajoute aux tables communes les soins des objets qui n'existent qu'à Unys (leurs numéros ne gênent personne). */
export function registerUnysEffects(rom: NdsRom): void {
  for (const item of readGen5Items(rom).items) {
    const id = itemFromUnys(item.id)
    const e = item.effect
    if (!isUnysItem(id) || !e) continue
    const heal = typeof e.heal === 'number' && e.heal > 0 ? e.heal : undefined
    if (heal !== undefined || e.cure || e.revive) ITEM_EFFECTS[id] = { heal, cure: e.cure, revive: e.revive }
    // une plume donne un seul point, les vitamines (communes à tous les jeux) en donnent dix
    const gains = Object.entries(e.ev ?? {})
    if (gains.length === 1 && gains[0][1] === 1) UNYS_WINGS[id] = gains[0][0] as Stat
  }
}

/** Plume : +1 point d'effort (255 par stat, 510 au total) ; faux si cela n'aurait aucun effet. */
export function useUnysWing(mon: StoredMon, id: number): boolean {
  const stat = UNYS_WINGS[id]
  if (!stat || mon.evs[stat] >= 255 || STAT_IDS.reduce((s, k) => s + mon.evs[k], 0) >= 510) return false
  mon.evs[stat] += 1
  return true
}

async function read<T>(f: (rom: NdsRom) => T): Promise<T | null> {
  try {
    const rom = await unysRom()
    return rom ? f(rom) : null
  } catch (e) {
    console.error('ROM Blanc 2, objets :', e)
    return null
  }
}

/** Attaque d'une CT/CS d'Unys ; undefined = pas une CT d'Unys. */
export async function unysTmMove(id: number): Promise<number | undefined> {
  if (!isUnysItem(id)) return undefined
  return (await read((rom) => gen5Machine(rom, itemToUnys(id))?.move)) ?? undefined
}

/** Icône d'un objet du Sac (data URL) ; null si la 5e génération ne l'a pas. */
export async function unysItemIcon(id: number): Promise<string | null> {
  const n = itemToUnys(id)
  if (n <= 0 || n >= UNYS_ITEM_COUNT) return null
  const img = await read((rom) => unysItemIconImage(rom, n))
  return img ? dsPng(img) : null
}

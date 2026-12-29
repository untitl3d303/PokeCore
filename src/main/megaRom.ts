// Méga-Gemmes et Méga-Bracelet lus dans Ultra-Soleil : quelles espèces en ont, noms, descriptions et icônes.
import { Dex } from '@pkmn/dex'
import { trLang } from '@shared/lang/tr'
import { isMegaItem, BRACELET_ITEM, MEGA_ITEM_BASE } from '@shared/mega'
import { parseFlim } from '@shared/n3ds/flim'
import { encodePngRgba } from './pngRgba'
import { gen7Rom } from './n3ds/gen7Data'
import { cleanText, gameTexts } from './n3ds/dexText'
import { ITEM_ICONS, MEGAS, readMegas } from './n3ds/dexTables'
import type { Rom3ds } from './n3ds/rom'
import { openGarc } from './n3ds/garc'

export { ITEM_ICONS }
const RAYQUAZA = 384
/** légendaires : leur gemme ne se donne pas, elle se vend après la Ligue */
export const LEGENDARY_MEGAS = [150, 380, 381, 719]

export interface MegaEntry {
  species: number
  /** numéro d'objet d'Ultra-Soleil ; 0 : Rayquaza, qui n'en a pas (Draco Ascension) */
  item: number
}

/**
 * Table du programme « objet -> icône » (u32 par objet) : repérée par son début (les 17 premiers objets ont l'icône de
 * leur numéro) et par ses Gemmes qui se suivent.
 */
export function findItemIconTable(code: Buffer, icons: number): number {
  for (let at = 0; at + 4 * 960 <= code.length; at += 4) {
    let i = 0
    while (i <= 16 && code.readUInt32LE(at + i * 4) === i) i++
    if (i <= 16) continue
    const gem = code.readUInt32LE(at + 656 * 4)
    if (gem > 16 && gem < icons && code.readUInt32LE(at + 657 * 4) === gem + 1) return at
  }
  throw new Error('table des icônes d’objets introuvable')
}

interface MegaRom {
  megas: MegaEntry[]
  name(item: number): string
  desc(item: number): string
  icon(item: number): string
}

let loaded: { rom: Rom3ds | null; lang: string; data: MegaRom | null } | null = null

export function megaRom(): MegaRom | null {
  const lang = trLang() === 'en' ? 'en' : 'fr'
  let rom: Rom3ds | null = null
  let failed: unknown
  try {
    rom = gen7Rom()
  } catch (e) {
    failed = e
  }
  // la ROM a changé : l'objet n'est plus le même
  if (loaded && loaded.rom === rom && loaded.lang === lang) return loaded.data
  if (failed) console.error('Ultra-Soleil, Méga-Gemmes :', failed)
  let data: MegaRom | null = null
  try {
    if (rom) {
      const cart = rom
      const text = gameTexts(rom, lang)
      const table = openGarc(rom, MEGAS)
      const megas: MegaEntry[] = []
      for (let s = 1; s < table.count; s++) for (const m of readMegas(table, s)) megas.push({ species: s, item: s === RAYQUAZA ? 0 : m.item })
      const art = openGarc(rom, ITEM_ICONS)
      let code: Buffer | null = null
      let at = 0
      const icons = new Map<number, string>()
      data = {
        megas,
        name: (item) => text('itemNames')[item] ?? '',
        desc: (item) => cleanText(text('itemTexts')[item] ?? ''),
        icon: (item) => {
          let url = icons.get(item)
          if (url === undefined) {
            if (!code) at = findItemIconTable((code = cart.code()), art.count)
            const f = parseFlim(art.get(code.readUInt32LE(at + item * 4)))
            icons.set(item, (url = `data:image/png;base64,${encodePngRgba(f.width, f.height, Buffer.from(f.rgba)).toString('base64')}`))
          }
          return url
        }
      }
    }
  } catch (e) {
    console.error('Ultra-Soleil, Méga-Gemmes :', e)
  }
  loaded = { rom, lang, data }
  return data
}

/** nom, description, icône d'une clé ou d'un numéro du Sac ; null si ce n'est pas un objet des Méga ou sans la ROM */
export const megaItemName = (num: number): string | null => (isMegaItem(num) ? (megaRom()?.name(num - MEGA_ITEM_BASE) ?? null) : null)
export const megaItemDesc = (num: number): string | undefined => (isMegaItem(num) ? megaRom()?.desc(num - MEGA_ITEM_BASE) : undefined)
// l'icône du Méga-Bracelet est un « ? » dans cette ROM (objet resté d'avant) : celle du Méga-Anneau (objet 696)
const iconItem = (item: number): number => (item === BRACELET_ITEM ? MEGA_RING_ITEM : item)
const MEGA_RING_ITEM = 696
export const megaItemIcon = (num: number): string | null => (isMegaItem(num) ? (megaRom()?.icon(iconItem(num - MEGA_ITEM_BASE)) ?? null) : null)

/** forme Méga (nom du simulateur) que cette espèce prend avec cette gemme */
export function megaForm(species: string, item: number): string | null {
  const gen = Dex.forGen(7)
  const s = gen.species.get(species)
  const stone = gen.items.all().find((i) => i.num === item && i.megaStone)
  return (stone?.megaStone as Record<string, string> | undefined)?.[s.name] ?? null
}

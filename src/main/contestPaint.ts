// Concours (Émeraude) : peinture d'un gagnant (image de face du monstre + effet de sa catégorie, calculé par la fonction du jeu) pour les tableaux.
// La ROM active est lue une fois (comme gbaCableCar) ; le résultat est gardé par (espèce, Shiny, effet, personnalité).
import { readFile } from 'fs/promises'
import { internalOf } from '@shared/dexOrder'
import type { ContestWinnerSave } from '@shared/contestHall'
import { isLetter, UNOWN_NUM } from '@shared/unown'
import { unownSpecies } from './gbaUnown'
import { findDexOrder } from './gbaDexOrder'
import { findTables, renderMon, type Seg } from './gbaBattle'
import { createReader, type Reader } from './gbaMaps'
import { CATEGORY_EFFECT, findPaintingFx, paintMon, pixelsOf, type PaintingFx } from './gbaPaintingFx'
import { activeRomPath } from './romStore'

interface Rom {
  path: string
  reader: Reader
  fx: PaintingFx
  pics: Seg
  pals: Seg[]
  order: number[] | null
}
let cached: Rom | null = null
const memo = new Map<string, Uint8ClampedArray | null>()

async function load(): Promise<Rom | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (cached?.path === path) return cached
  const reader = createReader(await readFile(path))
  const fx = findPaintingFx(reader)
  const { pics, pals } = findTables(reader)
  if (!fx || !pics[0] || !pals[0]) return null
  memo.clear()
  cached = { path, reader, fx, pics: pics[0], pals, order: findDexOrder(reader) }
  return cached
}

// Personnalité (0-255) d'un gagnant : les gagnants du jeu ont 0 ; les autres, une valeur tirée de leurs noms (jamais enregistrée par la sauvegarde)
export function personalityOf(w: ContestWinnerSave): number {
  let h = w.species
  for (const ch of `${w.nickname}/${w.trainer}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0
  return h & 0xff
}

export async function paintWinner(w: ContestWinnerSave, effectCategory: number, personality: number): Promise<Uint8ClampedArray | null> {
  const rom = await load()
  if (!rom) return null
  const key = `${w.species}/${w.form ?? 0}/${w.shiny}/${effectCategory}/${personality}`
  if (memo.has(key)) return memo.get(key) ?? null
  const normal = rom.pals[0]
  const shiny = rom.pals.find((s) => s.start === normal.start + normal.len * 8 && s.len === normal.len)
  const internal = internalOf(rom.order, w.species)
  let out: Uint8ClampedArray | null = null
  if (internal > 0 && internal < normal.len) {
    const pic = w.species === UNOWN_NUM && isLetter(w.form) && w.form > 0 ? unownSpecies(w.form) : internal // image de la lettre, palette de l'espèce
    const rgba = renderMon(rom.reader, rom.pics, w.shiny && shiny ? shiny : normal, pic, internal)
    out = paintMon(rom.reader, rom.fx, CATEGORY_EFFECT[Math.max(0, Math.min(4, effectCategory))], pixelsOf(rgba), personality)?.rgba ?? null
  }
  memo.set(key, out)
  return out
}

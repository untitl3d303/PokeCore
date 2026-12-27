import { readFile } from 'fs/promises'
import type { PartSheet } from '@shared/avatarSeg'
import { isDsRegion } from '@shared/game'
import type { SkinRegion } from '@shared/skin/skins'
import { PERSONNES } from '@shared/skin/tables'
import { createReader } from './gbaMaps'
import { extractIndexedSprites } from './gbaSprites'
import { overworldImages, spriteTable, type Image } from './nds/gen4/gen4Overworld'
import { WALK_ORDER, RUN_ORDER } from './nds/gen4/sinnohSheets'
import { openGen4 } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { listRoms, romPathOf } from './romStore'

// Planches de marche des personnages d'un jeu (couleurs indexées), lues dans la ROM du joueur pour composer son skin.
// Lues à la demande et gardées en mémoire : rien n'est écrit ni envoyé.
export type SkinSheets = Record<number, PartSheet>

export function gbaSkinSheets(rom: Buffer, ids: number[]): SkinSheets {
  const out: SkinSheets = {}
  for (const s of extractIndexedSprites(createReader(rom))) {
    if (ids.includes(s.id) && s.width === 16 && s.height === 32 && s.frames >= 9) out[s.id] = { width: 16, height: 32, frames: s.frames, pixels: s.pixels, pal: s.pal }
  }
  return out
}

// Les couleurs sont numérotées dans l'ordre où on les croise, face, dos puis gauche debout, dans le cadre 24 x 28 posé sur
// les pieds : les tables de cheveux (shared/skin/tables) comptent dessus.
function dsSheet(images: Image[]): PartSheet {
  const frames = [...WALK_ORDER, ...(images.length >= 32 ? RUN_ORDER : [])].map((i) => images[i]), width = frames[0].w, high = frames[0].h
  const color = (f: number, x: number, y: number): number => {
    const g = frames[f].rgba, a = (y * width + x) * 4
    return x < 0 || y < 0 || x >= width || y >= high || !g[a + 3] ? -1 : (g[a] << 16) | (g[a + 1] << 8) | g[a + 2]
  }
  let low = 0, bottom = 0 // pieds de la pose de face, puis de toute la planche
  frames.forEach((_, f) => { for (let y = 0; y < high; y++) for (let x = 0; x < width; x++) if (color(f, x, y) >= 0) { if (!f) low = y; bottom = Math.max(bottom, y + 1) } })
  const pal = [0], seen = new Map<number, number>()
  const add = (c: number): void => { if (c >= 0 && !seen.has(c)) { seen.set(c, pal.length); pal.push(c) } }
  for (let f = 0; f < 3; f++) for (let y = 0; y < 28; y++) for (let x = 0; x < 24; x++) add(color(f, x + ((width - 24) >> 1), low - 27 + y))
  const pixels = new Uint8Array(width * frames.length * bottom)
  frames.forEach((_, f) => { for (let y = 0; y < bottom; y++) for (let x = 0; x < width; x++) { const c = color(f, x, y); if (c >= 0) { add(c); pixels[y * width * frames.length + f * width + x] = seen.get(c)! } } })
  return { width, height: bottom, frames: frames.length, pixels, pal }
}

export function dsSkinSheets(rom: NdsRom, ids: number[]): SkinSheets {
  const out: SkinSheets = {}, table = spriteTable(rom)
  for (const id of ids) {
    const file = table.get(id)
    if (file === undefined) continue
    try {
      const images = overworldImages(rom, file)
      if (images.length >= 16 && images[0].w === 32) out[id] = dsSheet(images)
    } catch (e) {
      console.error(`Personnage ${id} illisible :`, e)
    }
  }
  return out
}

const memo = new Map<SkinRegion, { path: string; sheets: SkinSheets }>()

/** null : pas de ROM de ce jeu (ou elle a disparu). */
export async function skinSheets(region: SkinRegion): Promise<SkinSheets | null> {
  const path = (await listRoms())[region] ? await romPathOf(region) : null
  if (!path) return null
  const had = memo.get(region)
  if (had?.path === path) return had.sheets
  try {
    let sheets: SkinSheets
    if (isDsRegion(region)) {
      const rom = openGen4(path)
      try { sheets = dsSkinSheets(rom, PERSONNES[region]) } finally { rom.close() }
    } else sheets = gbaSkinSheets(await readFile(path), PERSONNES[region])
    memo.set(region, { path, sheets })
    return sheets
  } catch (e) {
    console.error('Personnages du jeu illisibles :', e)
    return null
  }
}

// Entrée animée d'une créature (Émeraude) : lue et calculée à la demande dans la ROM du joueur, rien sur le disque.
import { readFile } from 'node:fs/promises'
import { nationalOf } from '@shared/dexOrder'
import { decompressLz77 } from '@shared/lz77'
import type { MonAnims } from '@shared/monAnim'
import { runMonAnim, type FrameCmd } from '@shared/monAnimRun'
import { findMonAnimTables, readFrames, type MonAnimTables } from './gbaMonAnimTables'
import type { Seg } from './gbaBattle'
import { findDexOrder } from './gbaDexOrder'
import { unownSpecies } from './gbaUnown'
import { UNOWN_NUM } from '@shared/unown'
import { createReader, engineOf, type Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Numéros nationaux dont les « images » sont des formes et non deux poses (Zarbi, Spinda, Morphéo, Deoxys).
const ONE_POSE = new Set([201, 327, 351, 386])

export interface MonAnimRom {
  r: Reader
  tables: MonAnimTables
  internal: Map<number, number> // numéro national -> espèce de la ROM
}

export function openMonAnim(r: Reader): MonAnimRom | null {
  if (engineOf(r) !== 'emerald') return null // Rouge Feu et Vert Feuille n'ont pas cette animation
  const tables = findMonAnimTables(r)
  if (!tables) return null
  const order = findDexOrder(r)
  const internal = new Map<number, number>()
  for (let i = 1; i < 412; i++) {
    const n = nationalOf(order, i)
    if (n > 0 && !internal.has(n)) internal.set(n, i)
  }
  return { r, tables, internal }
}

// Images 64x64 côte à côte, `poses` premières de l'image compressée de l'espèce.
function sheet(r: Reader, pics: Seg, pal: Seg, species: number, poses: number, picAt = species): string {
  const tiles = decompressLz77(r.rom, r.off(r.u32(pics.start + picAt * 8)))
  const colors = decompressLz77(r.rom, r.off(r.u32(pal.start + species * 8)))
  const w = 64 * poses
  const rgba = Buffer.alloc(w * 64 * 4)
  for (let i = 0; i < poses * 0x1000; i++) {
    const pose = i >> 12
    const at = i & 0xfff
    const byte = tiles[(pose * 0x800 + (at >> 1)) % tiles.length]
    const ci = at & 1 ? byte >> 4 : byte & 15
    if (!ci) continue
    const tile = at >> 6
    const x = pose * 64 + (tile & 7) * 8 + (at & 7)
    const y = (tile >> 3) * 8 + ((at >> 3) & 7)
    const c = colors[ci * 2] | (colors[ci * 2 + 1] << 8)
    const o = (y * w + x) * 4
    for (let k = 0; k < 3; k++) rgba[o + k] = Math.round((((c >> (k * 5)) & 31) * 255) / 31)
    rgba[o + 3] = 255
  }
  return `data:image/png;base64,${encodePngRgba(w, 64, rgba).toString('base64')}`
}

export function monAnims(rom: MonAnimRom, dex: number, shiny: boolean, form = 0): MonAnims | null {
  const { r, tables: t } = rom
  const species = rom.internal.get(dex)
  if (!species) return null
  const picAt = dex === UNOWN_NUM && form > 0 ? unownSpecies(form) : species // Zarbi : image de la lettre, palette de l'espèce
  const u8 = (o: number): number => r.rom[o]
  const pal = shiny ? t.shiny : t.pal
  // la suite n° 1 est celle de l'entrée
  const list = r.u32(t.anims + species * 4)
  const frames: FrameCmd[] = (!ONE_POSE.has(dex) && readFrames(r, r.u32(r.off(list) + 4))) || []
  const front = runMonAnim(r.rom, t.funcs[u8(t.ids + species - 1)], u8(t.delay + species - 1), frames)
  const set = Math.max(0, u8(t.backSet + species) - 1)
  const back = [0, 1, 2].map((v) => runMonAnim(r.rom, t.funcs[u8(t.backIds + 3 * set + v)], 0, []).ticks)
  return {
    front: { sheet: sheet(r, t.pics, pal, species, 2, picAt), still: sheet(r, t.pics, pal, species, 1, picAt), ticks: front.ticks },
    back: { sheet: sheet(r, t.back, pal, species, 1, picAt), ticks: back, natureMod: [...r.rom.subarray(t.natureMod, t.natureMod + 25)] }
  }
}

let opened: { path: string; rom: Promise<MonAnimRom | null> } | null = null

/** Animation d'entrée pour la ROM active ; rien (image fixe) hors Émeraude ou si la ROM ne se lit pas. */
export async function emeraldMonAnim(path: string | null, dex: number, shiny: boolean, form = 0): Promise<MonAnims | undefined> {
  if (!path) return undefined
  if (opened?.path !== path) {
    opened = { path, rom: readFile(path).then((b) => openMonAnim(createReader(b))).catch(() => null) }
  }
  try {
    const rom = await opened.rom
    return (rom && monAnims(rom, dex, shiny, form)) || undefined
  } catch (e) {
    console.error('entrée animée illisible', dex, e)
    return undefined
  }
}

import { decompressLz77 } from '@shared/lz77'
import { findRuns, lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { encodePng } from './png'
import { encodePngRgba } from './pngRgba'

export const ENTRY_SIZE_BG = 20
const ENTRY_SIZE = ENTRY_SIZE_BG
const SCREEN_W = 240
const SCREEN_H = 160
const SCENE_ROWS = 14 // 240x112 : le reste est caché par la boîte de dialogue
const MAP_STRIDE = 32 // la carte est faite de blocs de 32x32 tuiles
export const ENTRY_W = MAP_STRIDE * 8
export const ENTRY_H = SCENE_ROWS * 8
const WIDE_W = MAP_STRIDE * 8 - SCREEN_W // 16 colonnes jamais affichées sur console
const FIRST_BANK = 2 // les 3 banques de la palette sont placées dans les banques 2, 3 et 4

export interface BattleBgFile {
  name: string
  data: Buffer
}

export interface BattleBgGfx {
  count: number
  files: BattleBgFile[]
}

function isBgEntry(r: Reader, p: number): boolean {
  const pal = lzSize(r, r.u32(p + 16))
  return (
    lzSize(r, r.u32(p)) >= 0x200 &&
    lzSize(r, r.u32(p + 4)) >= 0x800 &&
    lzSize(r, r.u32(p + 8)) >= 0x20 &&
    lzSize(r, r.u32(p + 12)) >= 0x200 &&
    pal >= 0x20 &&
    pal <= 0x200 &&
    pal % 0x20 === 0
  )
}

// Cherche la table des décors par sa structure : une longue suite d'entrées de 20 octets
// (tuiles, carte, tuiles d'entrée, carte d'entrée, palette), toutes compressées en LZ77.
export function findBattleBgTable(r: Reader): { start: number; count: number } | null {
  const runs = findRuns(r, ENTRY_SIZE, (p) => isBgEntry(r, p), 8)
  let best: { start: number; len: number } | null = null
  for (const run of runs) if (!best || run.len > best.len) best = run
  return best ? { start: best.start, count: best.len } : null
}

interface Layer {
  tiles: Uint8Array
  map: Uint8Array
  block: number // numéro du bloc de 32x32 tuiles à afficher
  rows: number // nombre de rangées de tuiles à dessiner
}

function readColors(pal: Uint8Array): number[] {
  const colors: number[] = []
  for (let c = 0; c + 1 < pal.length; c += 2) colors.push(pal[c] | (pal[c + 1] << 8))
  return colors
}

// Première banque réellement utilisée (la tuile 0, vide, est ignorée).
function firstBank(map: Uint8Array): number {
  let min = 15
  for (let o = 0; o + 1 < map.length; o += 2) {
    const e = map[o] | (map[o + 1] << 8)
    if ((e & 0x3ff) !== 0) min = Math.min(min, e >> 12)
  }
  return min === 15 ? FIRST_BANK : min
}

function setColor(buf: Buffer, i: number, c: number): void {
  buf[i] = Math.round(((c & 31) * 255) / 31)
  buf[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
  buf[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
  buf[i + 3] = 255
}

function drawLayer(layer: Layer, colors: number[], baseBank: number, transparent: boolean, W = SCREEN_W, H = SCREEN_H): Buffer {
  const rgba = Buffer.alloc(W * H * 4)
  const rows = Math.min(layer.rows, H / 8)
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < W / 8; tx++) {
      const o = (layer.block * MAP_STRIDE * MAP_STRIDE + ty * MAP_STRIDE + tx) * 2
      if (o + 2 > layer.map.length) continue
      const e = layer.map[o] | (layer.map[o + 1] << 8)
      const id = e & 0x3ff
      if (id === 0) continue
      const bank = Math.max(0, (e >> 12) - baseBank)
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const sy = e & 0x800 ? 7 - y : y
          const byte = layer.tiles[id * 32 + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? byte >> 4 : byte & 15
          if (ci === 0) continue
          setColor(rgba, ((ty * 8 + y) * W + tx * 8 + x) * 4, (colors[bank * 16 + ci] ?? 0) & 0x7fff)
        }
      }
    }
  }
  if (!transparent) {
    const backdrop = (colors[0] ?? 0) & 0x7fff
    for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] === 0) setColor(rgba, i, backdrop)
  }
  return rgba
}

function rgbaToRgb(rgba: Buffer): Buffer {
  const rgb = Buffer.alloc((rgba.length / 4) * 3)
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i]
    rgb[j + 1] = rgba[i + 1]
    rgb[j + 2] = rgba[i + 2]
  }
  return rgb
}

export interface BgRender {
  scene: Buffer // bloc 0 de la carte : le décor affiché pendant le combat (RGB 240x160)
  other: Buffer | null // bloc 1 : sert seulement à la planche de contrôle
  wide: Buffer // colonnes 240-255 de la carte du décor (RGB 16x112), hors écran sur console : fond seul, répété sur les côtés en écran large
  entry: Buffer // calque d'entrée (RGBA ENTRY_W x ENTRY_H, transparent) : hautes herbes qui glissent au début du combat
}

export function renderBattleBg(r: Reader, p: number): BgRender {
  return renderBattleBgParts(r, r.u32(p), r.u32(p + 4), r.u32(p + 8), r.u32(p + 12), r.u32(p + 16))
}

// Même rendu à partir des 5 paquets compressés (tuiles, carte, tuiles d entrée, carte d entrée, palette) : décors spéciaux d Émeraude.
export function renderBattleBgParts(r: Reader, tilesPtr: number, mapPtr: number, entryTilesPtr: number, entryMapPtr: number, palPtr: number): BgRender & { wideW: number } {
  const tiles = decompressLz77(r.rom, r.off(tilesPtr))
  const map = decompressLz77(r.rom, r.off(mapPtr))
  const entryTiles = decompressLz77(r.rom, r.off(entryTilesPtr))
  const entryMap = decompressLz77(r.rom, r.off(entryMapPtr))
  const colors = readColors(decompressLz77(r.rom, r.off(palPtr)))
  const base = firstBank(map)
  const blocks = Math.floor(map.length / (MAP_STRIDE * MAP_STRIDE * 2))
  const scene = drawLayer({ tiles, map, block: 0, rows: SCENE_ROWS }, colors, base, false)
  const full = rgbaToRgb(drawLayer({ tiles, map, block: 0, rows: SCENE_ROWS }, colors, base, false, MAP_STRIDE * 8, SCENE_ROWS * 8))
  const wide = Buffer.alloc(WIDE_W * SCENE_ROWS * 8 * 3)
  for (let y = 0; y < SCENE_ROWS * 8; y++) full.copy(wide, y * WIDE_W * 3, (y * MAP_STRIDE * 8 + SCREEN_W) * 3, (y * MAP_STRIDE * 8 + SCREEN_W + WIDE_W) * 3)
  const other = blocks > 1 ? drawLayer({ tiles, map, block: 1, rows: SCENE_ROWS }, colors, base, false) : null
  const entryRows = Math.ceil(entryMap.length / 2 / MAP_STRIDE)
  // carte d'entrée : 32 tuiles de large (256 px, elle se répète en défilant) sur 14 rangées (vérifié sur la ROM FR)
  const entry = drawLayer({ tiles: entryTiles, map: entryMap, block: 0, rows: entryRows }, colors, base, true, ENTRY_W, ENTRY_H)
  return { wideW: WIDE_W, scene: rgbaToRgb(scene), wide, other: other ? rgbaToRgb(other) : null, entry }
}

export function extractBattleBgs(r: Reader): BattleBgGfx | null {
  const table = findBattleBgTable(r)
  if (!table) return null
  const files: BattleBgFile[] = []
  let count = 0
  for (let i = 0; i < table.count; i++) {
    try {
      const out = renderBattleBg(r, table.start + i * ENTRY_SIZE)
      files.push({ name: `bg-${i}.png`, data: encodePng(SCREEN_W, SCREEN_H, out.scene) })
      files.push({ name: `bg-wide-${i}.png`, data: encodePng(WIDE_W, SCENE_ROWS * 8, out.wide) })
      files.push({ name: `bg-entry-${i}.png`, data: encodePngRgba(ENTRY_W, ENTRY_H, out.entry) })
      count = i + 1
    } catch {
      // décor illisible : ignoré
    }
  }
  return count > 0 ? { count, files } : null
}

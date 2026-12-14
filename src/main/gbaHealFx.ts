import { HEAL_CELL, VARIANTS, GLOW_COLORS, glowLevel } from '@shared/healAnim'
import type { Reader } from './gbaMaps'

// Images de la machine de soin (Ball 8x8 et écran 32x16, 4 images), retrouvées par leur structure :
//   deux modèles de sprite consécutifs (u16 0xFFFF, u16 étiquette de palette 0x1007, pointeurs : forme, animations, images, affines, rappel)
//   dont le 1er (balle) a une image de 0x20 octets et le 2e (écran) des images de 0x100 octets ;
//   palette : paire (pointeur, 0x1007) dont les 16 couleurs sont valides.
// Vérifié sur la ROM FR : modèles en 0x3C6300 et 0x3C6318, palette en 0x3C5328.
// Émeraude : écran de 24x16 (images de 0xC0 octets) et 2 images seulement ; on les répète et on les centre dans 32 px.
const PAL_TAG = 0x1007
const GENERAL_TAG = 0x1004 // Émeraude : l'écran prend la palette générale des effets de terrain

interface Found {
  ball: Uint8Array
  monitor: Uint8Array[]
  palette: number[]
  monitorPalette: number[] | null // Émeraude : palette propre à l'écran (qui ne clignote pas)
}

function findTemplates(r: Reader): { ball: number; monitor: number; monitorTag: number } | null {
  for (let o = 0; o + 48 <= r.rom.length; o += 4) {
    if (r.u16(o) !== 0xffff || r.u16(o + 2) !== PAL_TAG || r.u16(o + 24) !== 0xffff || (r.u16(o + 26) !== PAL_TAG && r.u16(o + 26) !== GENERAL_TAG)) continue
    let ok = true
    for (const q of [o + 4, o + 8, o + 12, o + 16, o + 28, o + 32, o + 36, o + 40]) if (!r.isPtr(r.u32(q))) ok = false
    if (!ok) continue
    const bi = r.off(r.u32(o + 12))
    const mi = r.off(r.u32(o + 36))
    if (r.isPtr(r.u32(bi)) && r.u16(bi + 4) === 0x20 && (r.u16(mi + 4) === 0x100 || r.u16(mi + 4) === 0xc0)) return { ball: bi, monitor: mi, monitorTag: r.u16(o + 26) }
  }
  return null
}

function readFound(r: Reader): Found | null {
  const t = findTemplates(r)
  if (!t) return null
  const ball = r.rom.subarray(r.off(r.u32(t.ball)), r.off(r.u32(t.ball)) + 0x20)
  const monitor: Uint8Array[] = []
  const size = r.u16(t.monitor + 4)
  for (let k = 0; k < 4; k++) {
    const e = t.monitor + k * 8
    if (!r.isPtr(r.u32(e)) || r.u16(e + 4) !== size) break
    monitor.push(r.rom.subarray(r.off(r.u32(e)), r.off(r.u32(e)) + size))
  }
  if (monitor.length < 2) return null
  const pal = spritePalette(r, PAL_TAG)
  const monitorPalette = t.monitorTag === PAL_TAG ? null : spritePalette(r, t.monitorTag)
  return pal ? { ball, monitor, palette: pal, monitorPalette } : null
}

// palette de sprite : structure {pointeur, étiquette, 0} dont les 16 couleurs sont valides
function spritePalette(r: Reader, tag: number): number[] | null {
  for (let o = 0; o + 8 <= r.rom.length; o += 4) {
    if (r.u32(o + 4) !== tag || !r.isPtr(r.u32(o)) || (r.u32(o) & 3) !== 0) continue
    const p = r.off(r.u32(o))
    const cols: number[] = []
    for (let c = 0; c < 16; c++) cols.push(r.u16(p + c * 2))
    if (cols.every((v) => v < 0x8000)) return cols
  }
  return null
}

function glowed(pal: number[], variant: number): number[] {
  const out = pal.slice()
  GLOW_COLORS.forEach((ci, k) => {
    const t = glowLevel(variant, k)
    const c = pal[ci]
    const lift = (v: number): number => v + (((31 - v) * t) >> 4)
    out[ci] = lift(c & 31) | (lift((c >> 5) & 31) << 5) | ((c >> 10) & 31) << 10 // rouge et vert montent vers le blanc, bleu inchangé
  })
  return out
}

// Feuille RGBA : VARIANTS cellules de HEAL_CELL x 16 px (balle puis 4 images d'écran), transparent là où l'indice vaut 0.
export function extractHealFx(r: Reader): { width: number; height: number; pixels: Buffer } | null {
  const f = readFound(r)
  if (!f) return null
  const width = VARIANTS * HEAL_CELL
  const pixels = Buffer.alloc(width * 16 * 4)
  const put = (pal: number[], x0: number, tiles: Uint8Array, wTiles: number, hTiles: number): void => {
    for (let ty = 0; ty < hTiles; ty++)
      for (let tx = 0; tx < wTiles; tx++)
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const byte = tiles[(ty * wTiles + tx) * 32 + y * 4 + (x >> 1)]
            const ci = x & 1 ? byte >> 4 : byte & 15
            if (ci === 0) continue
            const c = pal[ci]
            const i = (((ty * 8 + y) * width) + x0 + tx * 8 + x) * 4
            pixels[i] = Math.round(((c & 31) * 255) / 31)
            pixels[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
            pixels[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
            pixels[i + 3] = 255
          }
  }
  for (let v = 0; v < VARIANTS; v++) {
    const pal = glowed(f.palette, v)
    put(pal, v * HEAL_CELL, f.ball, 1, 1)
    for (let k = 0; k < 4; k++) {
      const m = f.monitor[k % f.monitor.length]
      const w = m.length / 64 // tuiles par rangée (2 rangées)
      put(f.monitorPalette ?? pal, v * HEAL_CELL + 8 + k * 32 + (32 - w * 8) / 2, m, w, 2)
    }
  }
  return { width, height: 16, pixels }
}

// Images des geysers et trous de l'arène de Vermilava (Émeraude), retrouvées par la structure de la ROM :
// - table des scripts d'effets de terrain (gbaFieldFx) : les effets « nuage de cendre » (49) et « jaillissement » (50) ont un script
//   qui charge une palette (struct {données, étiquette}) et appelle une fonction ;
// - cette fonction (exécutée à l'émulateur Thumb, appels remplacés) crée un sprite : son 1er argument ROM est un gabarit
//   (tuile, palette, taille, animations, table d'images {données, taille}, fonction) ;
// - images 16 × 16 (0x80 octets), animation = suite (image, durée) du gabarit ; palette retrouvée par l'étiquette du gabarit.
import { Cpu, Memory } from '@shared/thumb'
import { encodePngRgba } from './pngRgba'
import { drawSprite, readTemplate } from './gbaSpriteKit'
import { nativeOf, scriptPalettes } from './gbaFieldFx'
import type { LavaFxMeta, LavaSheet } from '@shared/lavaFx'
import type { Reader } from './gbaMaps'

const EFFECT_PUFF = 49 // FLDEFF_ASH_PUFF d'Émeraude (position dans la table des scripts : même rang dans les deux ROM)
const EFFECT_LAUNCH = 50 // FLDEFF_ASH_LAUNCH

// Table des scripts d'effets d'Émeraude : suite de pointeurs vers des scripts bien formés (commandes 0-3 : 5 octets, 4 : fin,
// 5 : 13 octets, 6-7 : 9 octets), la plus longue (80 entrées environ ; la recherche de Rouge Feu s'arrête aux commandes à 13 octets).
function scriptSize(r: Reader, o: number): number | null {
  let n = 0
  for (let k = 0; k < 6; k++) {
    const c = r.u8(o + n)
    if (c === 4) return n + 1
    const size = c <= 3 ? 5 : c === 5 ? 13 : c <= 7 ? 9 : 0
    if (!size) return null
    for (let q = 0; q < (size - 1) / 4; q++) if (!r.isPtr(r.u32(o + n + 1 + q * 4))) return null
    n += size
  }
  return null
}

export function findEmeraldEffectTable(r: Reader): { start: number; count: number } | null {
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    let n = 0
    while (n < 160) {
      const v = r.u32(p + n * 4)
      if (!r.isPtr(v) || r.u8(r.off(v)) === 4 || scriptSize(r, r.off(v)) === null) break
      n++
    }
    if (n >= 50) return { start: p, count: n }
    if (n > 0) p += n * 4 - 4
  }
  return null
}

function templateOf(r: Reader, fn: number): number | null {
  const cpu = new Cpu(new Memory(r.rom))
  let found: number | null = null
  cpu.hook = (addr, c) => {
    if (addr === (fn & ~1)) return false
    if (found === null && r.isPtr(c.r[0]) && (c.r[0] & 1) === 0 && readTemplate(r, c.r[0])) found = c.r[0]
    c.r[0] = 0
    return true
  }
  try {
    cpu.call(fn | 1, [], 5000)
  } catch {
    // le code a pu planter après la création du sprite : on garde ce qu'on a vu
  }
  return found
}

function sheetOf(r: Reader, table: { start: number; count: number }, effect: number): { sheet: LavaSheet; rgba: Buffer } | null {
  const fn = nativeOf(r, table, effect)
  if (fn === null) return null
  const tpl = templateOf(r, fn + 0x08000000)
  if (tpl === null) return null
  const t = readTemplate(r, tpl)
  const o = r.off(tpl)
  const imgs = r.u32(o + 12)
  const anims = r.u32(o + 8)
  if (!t || t.w !== 16 || t.h !== 16 || !r.isPtr(imgs) || !r.isPtr(anims)) return null
  // images : {données, taille 0x80}
  const frames: number[] = []
  while (frames.length < 8 && r.isPtr(r.u32(r.off(imgs) + frames.length * 8)) && r.u16(r.off(imgs) + frames.length * 8 + 4) === 0x80) frames.push(r.off(r.u32(r.off(imgs) + frames.length * 8)))
  if (frames.length < 2) return null
  const pal = scriptPalettes(r, table, effect).find((p) => p.tag === t.palTag)
  if (!pal) return null
  // animation 0 : (image, durée) jusqu'à la fin ; commandes de fin = valeurs négatives
  const cmds = r.off(r.u32(r.off(anims)))
  const anim: { img: number; wait: number }[] = []
  for (let i = 0; i < 12; i++) {
    const img = (r.u16(cmds + i * 4) << 16) >> 16
    const wait = (r.u16(cmds + i * 4 + 2) << 16) >> 16
    if (img < 0 || img >= frames.length || wait <= 0) break
    anim.push({ img, wait })
  }
  if (anim.length < 2) return null
  const w = 16 * frames.length
  const rgba = Buffer.alloc(w * 16 * 4)
  const tmp = Buffer.alloc(16 * 16 * 4)
  frames.forEach((base, f) => {
    tmp.fill(0)
    drawSprite(tmp, 16, 0, r.rom.subarray(base, base + 0x80), 0, 16, 16, pal.colors)
    for (let y = 0; y < 16; y++) tmp.copy(rgba, (y * w + f * 16) * 4, y * 64, y * 64 + 64)
  })
  return { sheet: { png: '', frames: frames.length, anim }, rgba }
}

export function readLavaFx(r: Reader): { meta: LavaFxMeta; files: { name: string; data: Buffer }[]; rgba: { puff: Buffer; launch: Buffer } } | null {
  const table = findEmeraldEffectTable(r)
  if (!table) return null
  const puff = sheetOf(r, table, EFFECT_PUFF)
  const launch = sheetOf(r, table, EFFECT_LAUNCH)
  if (!puff || !launch) return null
  puff.sheet.png = 'lavafx-puff.png'
  launch.sheet.png = 'lavafx-launch.png'
  const png = (s: { sheet: LavaSheet; rgba: Buffer }): { name: string; data: Buffer } => ({ name: s.sheet.png, data: encodePngRgba(16 * s.sheet.frames, 16, s.rgba) })
  return { meta: { puff: puff.sheet, launch: launch.sheet }, files: [png(puff), png(launch)], rgba: { puff: puff.rgba, launch: launch.rgba } }
}

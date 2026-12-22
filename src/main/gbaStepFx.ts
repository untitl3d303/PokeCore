// Images et séquences des effets de terrain sous les personnages, lues dans la ROM :
//   - table des objets d'effets : la fonction de la monture de Surf (effet 8) la charge puis lit son 8e modèle ;
//   - un modèle = { étiquette d'image, étiquette de palette, OAM, séquences, images, affine, fonction } ;
//   - palettes : celles que chargent les scripts d'effets, sinon celles des objets (déguisements : palettes PNJ),
//     sinon celle du joueur (ombres) ;
//   - traces de vélo : petite table 4x4 « sens d'avant, sens » retrouvée par sa forme.
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { paletteByTag, spritePalette } from './gbaSprites'
import { findFieldEffectTable, nativeOf, scriptPalettes, type FieldFxFile } from './gbaFieldFx'
import { FLDEFF } from '@shared/fieldFx'
import { extractReflect, splashSe } from './gbaStepFxReflect'
import { FXO, type StepFxFrame, type StepFxMeta, type StepFxSheet } from '@shared/stepFxRules'

const FLDEFF_SPLASH = 15

const SIZES = [
  [[8, 8], [16, 16], [32, 32], [64, 64]], // carré
  [[16, 8], [32, 8], [32, 16], [64, 32]], // large
  [[8, 16], [8, 32], [16, 32], [32, 64]] // haut
]
// déguisements : palettes PNJ 3, 2 et 1 (cases de palette fixées par leur fonction)
const DISGUISE_TAGS: Record<number, number> = { [FXO.treeDisguise]: 0x1105, [FXO.rockDisguise]: 0x1104, [FXO.sandDisguise]: 0x1103 }

function isTemplate(r: Reader, v: number): boolean {
  if (!r.isPtr(v) || v & 3) return false
  const o = r.off(v)
  return r.isPtr(r.u32(o + 4)) && r.isPtr(r.u32(o + 8)) && r.isPtr(r.u32(o + 12))
}

export function findFxObjectTable(r: Reader, effects = findFieldEffectTable(r)): number | null {
  const fn = effects ? nativeOf(r, effects, FLDEFF.surfBlob) : null
  if (fn === null) return null
  for (let pc = fn; pc < fn + 0x40; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xf800) !== 0x4800) continue
    const v = r.u32(((pc + 4) & ~3) + (ins & 0xff) * 4)
    if (!r.isPtr(v) || v & 3) continue
    const t = r.off(v)
    if ([0, 4, 7, 9, 15].every((i) => isTemplate(r, r.u32(t + i * 4)))) return t
  }
  return null
}

function anim(r: Reader, ptr: number): StepFxFrame[] | null {
  if (!r.isPtr(ptr)) return null
  const out: StepFxFrame[] = []
  for (let o = r.off(ptr); out.length < 32; o += 4) {
    const v = r.u32(o)
    const f = v & 0xffff
    if (f >= 0xfffd) return out.length ? out : null // fin, saut ou boucle
    const d = (v >>> 16) & 0x3f
    if (f > 63 || d === 0) return null
    out.push({ f, d, ...(v & (1 << 22) ? { h: true } : {}), ...(v & (1 << 23) ? { v: true } : {}) })
  }
  return null
}

function palette(r: Reader, id: number, tag: number, scripts: Map<number, number[]>): number[] | null {
  const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
  const raw = scripts.get(tag)
  if (raw) return raw.map((c) => (ch(c) << 16) | (ch(c >> 5) << 8) | ch(c >> 10))
  if (DISGUISE_TAGS[id]) return paletteByTag(r, DISGUISE_TAGS[id])
  return (tag !== 0xffff ? paletteByTag(r, tag) : null) ?? spritePalette(r, 0)
}

export function readFxSheet(r: Reader, table: number, id: number, scripts: Map<number, number[]>): { sheet: StepFxSheet; rgba: Buffer } | null {
  const v = r.u32(table + id * 4)
  if (!isTemplate(r, v)) return null
  const t = r.off(v)
  const oam = r.off(r.u32(t + 4))
  const size = SIZES[r.u16(oam) >>> 14]?.[r.u16(oam + 2) >>> 14]
  if (!size) return null
  const [w, h] = size
  const animsAt = r.off(r.u32(t + 8))
  const anims: StepFxFrame[][] = []
  while (anims.length < 10) {
    const a = anim(r, r.u32(animsAt + anims.length * 4))
    if (!a) break
    anims.push(a)
  }
  if (!anims.length) return null
  // images : {données, taille} à la suite ; on s'arrête à la première entrée d'une autre taille
  const images = r.off(r.u32(t + 12))
  const wanted = Math.max(...anims.flat().map((a) => a.f)) + 1
  const frames: number[] = []
  while (frames.length < wanted && r.isPtr(r.u32(images + frames.length * 8)) && r.u16(images + frames.length * 8 + 4) === (w * h) / 2) frames.push(r.off(r.u32(images + frames.length * 8)))
  const pal = palette(r, id, r.u16(t + 2), scripts)
  if (!frames.length || !pal) return null
  const width = w * frames.length
  const rgba = Buffer.alloc(width * h * 4)
  frames.forEach((base, f) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const byte = r.u8(base + ((y >> 3) * (w >> 3) + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1))
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (!ci) continue
        const i = (y * width + f * w + x) * 4
        rgba[i] = pal[ci] >> 16
        rgba[i + 1] = (pal[ci] >> 8) & 255
        rgba[i + 2] = pal[ci] & 255
        rgba[i + 3] = 255
      }
  })
  const clean = anims.map((a) => a.map((c) => ({ ...c, f: Math.min(c.f, frames.length - 1) })))
  return { sheet: { w, h, n: frames.length, anims: clean }, rgba }
}

// Table des traces de vélo : en ligne droite la séquence est celle du sens (1 à 4), en virage 5 à 8, chacune deux fois.
export function findBikeTurns(r: Reader): number[] | null {
  const straight: Record<number, number> = { 0: 1, 1: 2, 4: 1, 5: 2, 10: 3, 11: 4, 14: 3, 15: 4 }
  const fixed = Object.entries(straight).map(([i, v]) => [Number(i), v])
  const turns = [2, 3, 6, 7, 8, 9, 12, 13]
  for (let p = 0; p + 16 <= r.rom.length; p++) {
    if (r.rom[p] !== 1 || !fixed.every(([i, v]) => r.rom[p + i] === v)) continue
    const count = [0, 0, 0, 0]
    for (const i of turns) if (r.rom[p + i] >= 5 && r.rom[p + i] <= 8) count[r.rom[p + i] - 5]++
    if (count.every((c) => c === 2)) return [...r.rom.subarray(p, p + 16)]
  }
  return null
}

export function extractStepFx(r: Reader): { meta: StepFxMeta; files: FieldFxFile[] } | null {
  const effects = findFieldEffectTable(r)
  const table = findFxObjectTable(r, effects)
  if (!effects || table === null) return null
  const scripts = new Map<number, number[]>()
  for (let i = 0; i < effects.count; i++) for (const p of scriptPalettes(r, effects, i)) if (!scripts.has(p.tag)) scripts.set(p.tag, p.colors)
  const meta: StepFxMeta = { sheets: {}, bikeTurns: findBikeTurns(r) }
  const files: FieldFxFile[] = []
  for (const id of Object.values(FXO)) {
    const s = readFxSheet(r, table, id, scripts)
    if (!s) continue
    meta.sheets[id] = s.sheet
    files.push({ name: `stepfx-${id}.png`, data: encodePngRgba(s.sheet.w * s.sheet.n, s.sheet.h, s.rgba) })
  }
  meta.reflect = extractReflect(r, table)
  const splash = nativeOf(r, effects, FLDEFF_SPLASH)
  meta.puddleSe = splash === null ? null : splashSe(r, splash)
  return files.length ? { meta, files } : null
}

import { fieldSounds } from './gbaFieldSe'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { spritePalette, toPng, type SpriteOut } from './gbaSprites'
import { FLDEFF, SURF_BLOB_ID, type FieldFxMeta, type BlobDir } from '@shared/fieldFx'

// Effets de terrain (attaques CS hors combat, Surf), retrouvés en suivant le code de la ROM, jamais par adresse :
//   table des scripts d'effets (gFieldEffectScriptPointers) = 60+ pointeurs vers de petits scripts
//   (commandes 0-2 : charger, 3 : appeler une fonction, 4 : fin, 5-7 : charger + appeler).
// Numéros FR/LG (vérifiés sur la ROM FR, table en 0x1D7E80) : 2 Coupe sur un arbre, 6 bandeau « montrer le monstre »,
// 8 monture de Surf, 37 Éclate-Roc, 40 Force.
//   - monture de Surf : la fonction de l'effet 8 lit le modèle n°7 de la table des objets d'effets (ldr r0,=table ; ldr r0,[r0,#28]),
//     3 images 32x32 ; elle est dessinée avec la palette 0 (celle du joueur).
//   - bandeau : la fonction de l'effet 6 crée la tâche « extérieur » (1er pointeur de fonction) ou « intérieur » (2e) ;
//     chaque tâche lit sa table d'étapes ; l'étape 1 copie les images puis la palette, et appelle la fonction qui pose la carte de tuiles.
//     FR : extérieur images 0x3C5968, palette 0x3C5B68, carte 0x3C5B88 ; intérieur images 0x3C5E08, palette 0x3C5E88, carte 0x3C5EA8 (10 lignes de 32).
//   - sons : la fonction de l'effet range un rappel (pointeur de fonction) qui commence par « mov r0,#son ; bl PlaySE » (Coupe 121, Éclate-Roc 124).
export const BAND_W = 256
export const BAND_H = 80

const BASE = 0x08000000
const fnOff = (v: number): number => (v & ~1) - BASE
const isFn = (r: Reader, v: number): boolean => (v & 1) === 1 && r.isPtr(v)
const isData = (r: Reader, v: number): boolean => (v & 1) === 0 && r.isPtr(v)

function scriptOk(r: Reader, o: number): boolean {
  for (let k = 0; k < 6; k++) {
    const c = r.u8(o)
    if (c === 4) return true
    if (c <= 3) {
      if (!r.isPtr(r.u32(o + 1))) return false
      o += 5
    } else if (c <= 7) {
      if (!r.isPtr(r.u32(o + 1)) || !r.isPtr(r.u32(o + 5))) return false
      o += 9
    } else return false
  }
  return false
}

// Les scripts sont pour la plupart différents : une longue suite du même pointeur (vue sur Émeraude) n'est pas la table.
export function findFieldEffectTable(r: Reader): { start: number; count: number } | null {
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    let n = 0
    const seen = new Set<number>()
    while (n < 120) {
      const v = r.u32(p + n * 4)
      if (!r.isPtr(v) || !scriptOk(r, r.off(v))) break
      seen.add(v)
      n++
    }
    if (n >= 60 && seen.size >= 40) return { start: p, count: n }
    if (n > 0) p += n * 4 - 4
  }
  return null
}

// Fonction C appelée par le script d'effet n°i (première commande 3, ou 5-7).
export function nativeOf(r: Reader, table: { start: number; count: number }, i: number): number | null {
  if (i >= table.count) return null
  const o = r.off(r.u32(table.start + i * 4))
  const c = r.u8(o)
  const v = c === 3 ? r.u32(o + 1) : c >= 5 && c <= 7 ? r.u32(o + 5) : 0
  return isFn(r, v) ? fnOff(v) : null
}

// Palettes de sprites {données, étiquette} chargées par le script d'effet n°i (commandes 1 et 2 : palette ; 5 : image puis palette ; 7 : palette puis fonction).
export function scriptPalettes(r: Reader, table: { start: number; count: number }, i: number): { tag: number; colors: number[] }[] {
  const out: { tag: number; colors: number[] }[] = []
  if (i >= table.count) return out
  let o = r.off(r.u32(table.start + i * 4))
  for (let k = 0; k < 6; k++) {
    const c = r.u8(o)
    if (c === 4) break
    const ptr = c === 1 || c === 2 || c === 7 ? r.u32(o + 1) : c === 5 ? r.u32(o + 5) : 0
    if (isData(r, ptr) && isData(r, r.u32(r.off(ptr)))) {
      const tag = r.u16(r.off(ptr) + 4)
      const d = r.off(r.u32(r.off(ptr)))
      out.push({ tag, colors: Array.from({ length: 16 }, (_, j) => r.u16(d + j * 2) & 0x7fff) })
    }
    o += c <= 3 ? 5 : c === 5 ? 13 : 9
  }
  return out
}

// ldr rX,[pc,#imm] des `len` premiers octets d'une fonction : (adresse de l'instruction, valeur chargée), dans l'ordre.
function literals(r: Reader, fn: number, len: number): { pc: number; value: number }[] {
  const out: { pc: number; value: number }[] = []
  for (let pc = fn; pc < fn + len; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xf800) === 0x4800) out.push({ pc, value: r.u32(((pc + 4) & ~3) + (ins & 0xff) * 4) })
  }
  return out
}

// Cibles des « bl » des `len` premiers octets d'une fonction (décalages dans la ROM).
function blTargets(r: Reader, fn: number, len: number): number[] {
  const out: number[] = []
  for (let pc = fn; pc + 4 <= fn + len; pc += 2) {
    const hi = r.u16(pc)
    const lo = r.u16(pc + 2)
    if ((hi & 0xf800) !== 0xf000 || (lo & 0xf800) !== 0xf800) continue
    const off = (((hi & 0x7ff) << 21) >> 9) | ((lo & 0x7ff) << 1)
    out.push(pc + 4 + off)
    pc += 2
  }
  return out
}

function rgbPalette(r: Reader, o: number): number[] | null {
  const pal: number[] = []
  for (let i = 0; i < 16; i++) {
    const c = r.u16(o + i * 2)
    if (c >= 0x8000) return null
    const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
    pal.push((ch(c) << 16) | (ch(c >> 5) << 8) | ch(c >> 10))
  }
  return pal
}

// Tuile 4 bits (8x8) posée dans une image RGBA (index 0 = transparent).
function putTile(r: Reader, rgba: Buffer, width: number, tiles: number, t: number, pal: number[], dx: number, dy: number, hf = false, vf = false): void {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const sx = hf ? 7 - x : x
      const sy = vf ? 7 - y : y
      const byte = r.u8(tiles + t * 32 + sy * 4 + (sx >> 1))
      const ci = sx & 1 ? byte >> 4 : byte & 15
      if (ci === 0) continue
      const c = pal[ci]
      const i = ((dy + y) * width + dx + x) * 4
      rgba[i] = c >> 16
      rgba[i + 1] = (c >> 8) & 255
      rgba[i + 2] = c & 255
      rgba[i + 3] = 255
    }
}

function surfBlob(r: Reader, table: { start: number; count: number }): { sheet: SpriteOut; dirs: BlobDir[] } | null {
  const fn = nativeOf(r, table, FLDEFF.surfBlob)
  const pal = spritePalette(r, 2) // planche du joueur sur Surf : même palette (étiquette 0x1100) que le joueur
  if (fn === null || !pal) return null
  for (const { pc, value } of literals(r, fn, 0x40)) {
    if (!isData(r, value)) continue
    const next = r.u16(pc + 2)
    if ((next & 0xf800) !== 0x6800) continue // ldr rX,[rY,#imm]
    const tp = r.u32(r.off(value) + ((next >> 6) & 31) * 4)
    if (!isData(r, tp)) continue
    const t = r.off(tp)
    if (r.u16(t) !== 0xffff || !isData(r, r.u32(t + 12)) || !isData(r, r.u32(t + 8))) continue
    const imgs = r.off(r.u32(t + 12))
    const frames: number[] = []
    while (frames.length < 4 && isData(r, r.u32(imgs + frames.length * 8)) && r.u16(imgs + frames.length * 8 + 4) === 0x200) frames.push(r.off(r.u32(imgs + frames.length * 8)))
    if (frames.length < 3) continue
    // animations 0-3 (bas, haut, gauche, droite) : première image et retournement de chacune
    const anims = r.off(r.u32(t + 8))
    const dirs: BlobDir[] = []
    for (let a = 0; a < 4; a++) {
      const cmd = r.u32(r.off(r.u32(anims + a * 4)))
      dirs.push({ frame: Math.min(frames.length - 1, cmd & 0xffff), flip: (cmd & (1 << 22)) !== 0 })
    }
    const w = 32 * frames.length
    const pixels = new Uint8Array(w * 32)
    frames.forEach((base, f) => {
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          const byte = r.u8(base + ((y >> 3) * 4 + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1))
          pixels[y * w + f * 32 + x] = x & 1 ? byte >> 4 : byte & 15
        }
    })
    return { sheet: toPng({ id: SURF_BLOB_ID, width: 32, height: 32, frames: frames.length, pixels, pal }), dirs }
  }
  return null
}

// Étapes (fonctions) des tâches « extérieur » et « intérieur » du bandeau.
function bandSteps(r: Reader, table: { start: number; count: number }): number[][] | null {
  const fn = nativeOf(r, table, FLDEFF.showMon)
  if (fn === null) return null
  const tasks = literals(r, fn, 0x30).map((l) => l.value).filter((v) => isFn(r, v)).slice(0, 2)
  if (tasks.length < 2) return null
  const out: number[][] = []
  for (const task of tasks) {
    let steps: number[] | null = null
    for (const { value } of literals(r, fnOff(task), 0x20)) {
      if (!isData(r, value)) continue
      const list: number[] = []
      while (list.length < 12 && isFn(r, r.u32(r.off(value) + list.length * 4))) list.push(fnOff(r.u32(r.off(value) + list.length * 4)))
      if (list.length >= 5) {
        steps = list
        break
      }
    }
    if (!steps) return null
    out.push(steps)
  }
  return out
}

// Étape 1 : images puis palette (deux premiers pointeurs de données) ; carte de tuiles posée par une fonction appelée
// à l'étape 1 (extérieur) ou 2 (intérieur, colonne par colonne).
function bandData(r: Reader, steps: number[]): { gfx: number; pal: number[]; map: number | null } | null {
  const step = steps[1]
  const data = literals(r, step, 0xa0).map((l) => l.value).filter((v) => isData(r, v))
  if (data.length < 2) return null
  const pal = rgbPalette(r, r.off(data[1]))
  if (!pal) return null
  let map: number | null = null
  for (const t of [...blTargets(r, step, 0xa0), ...blTargets(r, steps[2], 0x60)]) {
    if (t < 0 || t >= r.rom.length) continue
    const m = literals(r, t, 0x60).map((l) => l.value).find((v) => isData(r, v))
    if (m !== undefined && r.off(m) !== r.off(data[0]) && r.off(m) !== r.off(data[1])) {
      map = r.off(m)
      break
    }
  }
  return { gfx: r.off(data[0]), pal, map }
}

// Bandeau : carte de tuiles de la ROM (32 x 10 tuiles), répétée en largeur à l'affichage.
function renderBand(r: Reader, d: { gfx: number; pal: number[]; map: number }): Buffer {
  const rgba = Buffer.alloc(BAND_W * BAND_H * 4)
  for (let i = 0; i < 32 * 10; i++) {
    const e = r.u16(d.map + i * 2)
    putTile(r, rgba, BAND_W, d.gfx, e & 0x3ff, d.pal, (i % 32) * 8, Math.floor(i / 32) * 8, (e & 0x400) !== 0, (e & 0x800) !== 0)
  }
  // couleur 0 : fond opaque du bandeau (le jeu affiche le calque derrière une fenêtre, couleur de fond = couleur 0 de la palette)
  for (let p = 0; p < BAND_W * BAND_H; p++) {
    if (rgba[p * 4 + 3]) continue
    rgba[p * 4] = d.pal[0] >> 16
    rgba[p * 4 + 1] = (d.pal[0] >> 8) & 255
    rgba[p * 4 + 2] = d.pal[0] & 255
    rgba[p * 4 + 3] = 255
  }
  return rgba
}

// Son joué par le rappel de l'effet (Coupe, Éclate-Roc) : « mov r0,#son ; bl PlaySE » au début du rappel.
function callbackSe(r: Reader, table: { start: number; count: number }, i: number): number | null {
  const fn = nativeOf(r, table, i)
  if (fn === null) return null
  for (const { value } of literals(r, fn, 0x40)) {
    if (!isFn(r, value)) continue
    const cb = fnOff(value)
    for (let pc = cb; pc < cb + 8; pc += 2) {
      const ins = r.u16(pc)
      if ((ins & 0xff00) === 0x2000 && (r.u16(pc + 2) & 0xf800) === 0xf000) return ins & 0xff
    }
  }
  return null
}

export interface FieldFxFile {
  name: string
  data: Buffer
}

export function extractFieldFx(r: Reader): { meta: FieldFxMeta; files: FieldFxFile[]; blob: SpriteOut | null } | null {
  const table = findFieldEffectTable(r)
  if (!table) return null
  const files: FieldFxFile[] = []
  const meta: FieldFxMeta = { cutSe: callbackSe(r, table, FLDEFF.cutTree), smashSe: callbackSe(r, table, FLDEFF.rockSmash), blobDirs: null, band: false, bandIndoor: false }
  Object.assign(meta, fieldSounds(r, meta.cutSe))
  const blob = surfBlob(r, table)
  if (blob) meta.blobDirs = blob.dirs
  const steps = bandSteps(r, table)
  const out = steps ? bandData(r, steps[0]) : null
  if (out?.map != null) {
    files.push({ name: 'fieldmove-band.png', data: encodePngRgba(BAND_W, BAND_H, renderBand(r, { ...out, map: out.map })) })
    meta.band = true
  }
  const ind = steps ? bandData(r, steps[1]) : null
  if (ind?.map != null) {
    files.push({ name: 'fieldmove-band-in.png', data: encodePngRgba(BAND_W, BAND_H, renderBand(r, { ...ind, map: ind.map })) })
    meta.bandIndoor = true
  }
  return { meta, files, blob: blob?.sheet ?? null }
}

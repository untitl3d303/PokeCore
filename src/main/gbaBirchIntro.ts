import { decompressLz77 } from '@shared/lz77'
import { blTargets, romLiterals } from '@shared/romScan'
import { nationalOf } from '@shared/dexOrder'
import type { BirchIntroMeta } from '@shared/api'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { encodePngRgba } from './pngRgba'
import { lzSize } from './gbaBattle'
import { findDexOrder } from './gbaDexOrder'
import { extractTrainers } from './gbaTrainers'
import { encodeText, pictureOf, refsTo, stringStart, textAt, trainerPicTables } from './gbaOakIntro'

// Discours d'ouverture du Prof. Seko (Émeraude) : textes, images, monstre, musique et listes de noms lus dans la
// ROM du joueur (code du discours, main_menu d'Émeraude) ; ils restent dans son cache. Rien n'est commité.
// Repères vérifiés sur les ROM FR et USA (mêmes adresses de code, thumbdis) : chargement du décor 0x80307C0,
// objets du discours 0x803192C (Seko 0x80B5F58, Nénupiot 0x80318F4, classe -> image 0x806EFF0), noms 0x8031DB0.

export interface BirchIntroData {
  texts: string[] // les 9 textes, dans l'ordre du discours (voir T dans BirchIntro.tsx)
  meta: BirchIntroMeta
  files: { name: string; data: Buffer }[]
}

const RUN = 8 // textes rangés à la suite (tous sauf « Ceci est un {#Mon} », rangé avec les textes de menus)
// Début du discours, par langue (juste pour retrouver l'endroit ; tout le reste vient du code).
const ANCHORS = ['Hi! Sorry to keep you waiting', 'Bonjour! Désolé pour l']
const NAME = /^[A-Z0-9ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜ.:' -]+$/

const u16At = (r: Reader, o: number): number => r.u16(o & ~1)
const isBl = (r: Reader, o: number): boolean => (r.u16(o) & 0xf800) === 0xf000 && (r.u16(o + 2) & 0xf800) === 0xf800
const blAt = (r: Reader, o: number): number => {
  const hi = ((r.u16(o) & 0x7ff) << 21) >> 9
  return (0x08000000 + o + 4 + hi + ((r.u16(o + 2) & 0x7ff) << 1)) >>> 0
}
const isLdrPc = (h: number, rd: number): boolean => (h & 0xf800) === 0x4800 && ((h >> 8) & 7) === rd
const lit = (r: Reader, o: number): number => r.u32(((o + 4) & ~3) + (r.u16(o) & 0xff) * 4)

function findSpeech(r: Reader): { texts: string[]; refs: number[] } | null {
  for (const anchor of ANCHORS) {
    const needle = encodeText(anchor)
    if (!needle) continue
    let from = 0
    for (let tries = 0; tries < 20; tries++) {
      const hit = r.rom.indexOf(needle, from)
      if (hit < 0) break
      from = hit + 1
      if (stringStart(r, hit) !== hit) continue
      const texts: string[] = []
      const refs: number[] = []
      let o = hit
      // une copie inutilisée de « Ceci est un {#Mon} » est rangée dans la suite, sans référence : sautée
      for (let k = 0; k < RUN + 2 && texts.length < RUN; k++) {
        const t = decode(r, o)
        const ref = refsTo(r, o)[0] ?? -1
        if (t === null || (ref >= 0 && refs.length > 0 && ref <= refs[refs.length - 1])) break
        if (ref >= 0) {
          texts.push(t)
          refs.push(ref)
        }
        while (r.u8(o) !== 0xff) o++
        o++
      }
      if (texts.length === RUN && refs[RUN - 1] - refs[0] < 0x2000) return { texts, refs }
    }
  }
  return null
}

function colors(r: Reader, at: number, n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(r.u16(at + i * 2))
  return out
}

function put(rgba: Buffer, o: number, c: number): void {
  rgba[o] = Math.round(((c & 31) * 255) / 31)
  rgba[o + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
  rgba[o + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
  rgba[o + 3] = 255
}

// Fond du discours (plan 1, 4 bits, carte 32x32) : 256x160 (le jeu le fait défiler quand l'estrade glisse).
// Couleurs : 2 palettes, puis les 8 couleurs du dégradé posées à partir de la couleur 1 (comme LoadPalette du code).
function renderBg(r: Reader, tilesPtr: number, mapPtr: number, pal: number[]): Buffer {
  const tiles = decompressLz77(r.rom, r.off(tilesPtr))
  const map = decompressLz77(r.rom, r.off(mapPtr))
  const W = 256
  const rgba = Buffer.alloc(W * 160 * 4)
  for (let i = 0; i < W * 160; i++) put(rgba, i * 4, pal[0])
  for (let ty = 0; ty < 20; ty++)
    for (let tx = 0; tx < 32; tx++) {
      const e = map[(ty * 32 + tx) * 2] | (map[(ty * 32 + tx) * 2 + 1] << 8)
      const bank = (e >> 12) * 16
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const sy = e & 0x800 ? 7 - y : y
          const b = tiles[(e & 0x3ff) * 32 + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? b >> 4 : b & 15
          if (ci !== 0) put(rgba, ((ty * 8 + y) * W + tx * 8 + x) * 4, pal[bank + ci] ?? 0)
        }
    }
  return encodePngRgba(W, 160, rgba)
}

// Image d'objet 64x64 (4 bits, tuiles rangées 8 par ligne, non compressées), palette non compressée.
function renderSprite64(r: Reader, tilesPtr: number, palPtr: number): Buffer {
  const tiles = r.rom.subarray(r.off(tilesPtr), r.off(tilesPtr) + 0x800)
  const pal = colors(r, r.off(palPtr), 16)
  const rgba = Buffer.alloc(64 * 64 * 4)
  for (let t = 0; t < 64; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const b = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0
        const ci = x & 1 ? b >> 4 : b & 15
        if (ci !== 0) put(rgba, (((t >> 3) * 8 + y) * 64 + (t & 7) * 8 + x) * 4, pal[ci])
      }
  return encodePngRgba(64, 64, rgba)
}

function nameList(r: Reader, at: number, max: number): string[] {
  const out: string[] = []
  for (let k = 0; k < max; k++) {
    const t = textAt(r, r.u32(at + k * 4))
    if (!t || t.length > 12 || !NAME.test(t)) break
    out.push(t)
  }
  return out
}

function mostCommon(names: string[]): string | null {
  const n = new Map<string, number>()
  for (const s of names) n.set(s, (n.get(s) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export function extractBirchIntro(r: Reader): BirchIntroData | null {
  const speech = findSpeech(r)
  if (!speech) return null
  const { refs } = speech
  // « Ceci est un {#Mon} » : texte chargé entre le premier et le deuxième texte de la suite
  let monText: string | null = null
  for (let p = refs[0] + 4; p < refs[1] && !monText; p += 4) monText = textAt(r, r.u32(p))
  if (!monText) return null
  const texts = [speech.texts[0], monText, ...speech.texts.slice(1)]
  const lo = refs[0] - 0x400
  const hi = refs[RUN - 1] + 0xc00
  const files: BirchIntroData['files'] = []

  // chargement du décor : LZ77UnCompVram(tuiles, VRAM) « ldr r0 ; mov r1,#192 ; lsl r1,r1,#19 ; bl », puis la carte,
  // LoadPalette(palettes, 0, 64) et LoadPalette(dégradé, 1, 16)
  let init = -1
  for (let o = lo; o < hi && init < 0; o += 2)
    if (isLdrPc(r.u16(o), 0) && r.u16(o + 2) === 0x21c0 && r.u16(o + 4) === 0x04c9 && isBl(r, o + 6)) init = o
  if (init < 0) return null
  const tilesPtr = lit(r, init)
  let mapPtr = -1
  let palPtr = -1
  let gradPtr = -1
  let song: number | null = null
  for (let o = init + 10; o < init + 0x80; o += 2) {
    const h = r.u16(o)
    if (mapPtr < 0 && isLdrPc(h, 0) && isLdrPc(r.u16(o + 2), 1) && lzSize(r, lit(r, o)) > 0) mapPtr = lit(r, o)
    if (palPtr < 0 && isLdrPc(h, 0) && r.u16(o + 2) === 0x2100 && r.u16(o + 4) === 0x2240) palPtr = lit(r, o)
    if (gradPtr < 0 && isLdrPc(h, 0) && r.u16(o + 2) === 0x2101 && r.u16(o + 4) === 0x2210) gradPtr = lit(r, o)
    // PlayBGM(K*2) « mov r0,#K ; lsl r0,r0,#1 ; bl »
    if (song === null && h >> 8 === 0x20 && r.u16(o + 2) === 0x0040 && isBl(r, o + 4)) song = (h & 0xff) * 2
  }
  // Le code charge &dégradé[8] (8 couleurs noires) : décor éteint. Pour l'allumer / l'éteindre, il recharge
  // dégradé[k..k+7] en couleurs 1-8, k de 8 à 0 et retour : un fond par k (birch-intro-bg-0 = allumé).
  if (mapPtr > 0 && palPtr > 0 && gradPtr > 0) {
    const grad = colors(r, r.off(gradPtr) - 16, 16)
    for (let k = 0; k <= 8; k++) {
      const pal = colors(r, r.off(palPtr), 32)
      for (let i = 0; i < 8; i++) pal[1 + i] = grad[k + i]
      files.push({ name: `birch-intro-bg-${k}.png`, data: renderBg(r, tilesPtr, mapPtr, pal) })
    }
  }

  // objets du discours : la fonction appelée par le chargement qui est rangée dans la zone du discours
  const objs = blTargets(r.rom, 0x08000000 + init, 120).find((t) => r.off(t) > lo && r.off(t) < hi)
  if (objs === undefined) return null
  const calls = blTargets(r.rom, objs, 200)
  // Seko : 1re fonction appelée ; LoadSpritePalette({couleurs, étiquette}) puis CreateSprite(modèle) dont les
  // images (+12) sont {tuiles non compressées, taille 0x800}
  const [palette, template] = romLiterals(r.rom, calls[0], 40).filter((v) => r.isPtr(v))
  if (palette === undefined || template === undefined || !r.isPtr(r.u32(r.off(template) + 12))) return null
  const frame = r.off(r.u32(r.off(template) + 12))
  if (r.u16(frame + 4) !== 0x800 || !r.isPtr(r.u32(frame))) return null
  files.push({ name: 'birch-intro-birch.png', data: renderSprite64(r, r.u32(frame), r.u32(r.off(palette))) })
  // monstre montré : 2e fonction appelée, qui charge le numéro interne de l'espèce (Nénupiot)
  const internal = romLiterals(r.rom, calls[1], 20).find((v) => v > 0 && v < 412) ?? 0
  const species = internal > 0 ? nationalOf(findDexOrder(r), internal) || null : null
  // images du joueur : « mov r0,#classe ; bl FacilityClassToPicIndex » (table d'octets classe -> image) pour garçon puis fille
  const picOf: number[] = []
  for (let o = r.off(objs); o < r.off(objs) + 0x200 && picOf.length < 2; o += 2) {
    if (u16At(r, o) >> 8 !== 0x20 || !isBl(r, o + 2)) continue
    const f = blAt(r, o + 2)
    const table = romLiterals(r.rom, f, 8).find((v) => r.isPtr(v))
    if (f === calls[0] || table === undefined || r.off(f) < 0x1000) continue
    picOf.push(r.u8(r.off(table) + (u16At(r, o) & 0xff)))
  }
  if (picOf.length < 2) return null
  const { pics, pals } = trainerPicTables(r)
  const boy = pictureOf(r, pics, pals, picOf[0])
  const girl = pictureOf(r, pics, pals, picOf[1])
  if (!boy || !girl) return null
  files.push({ name: 'birch-intro-boy.png', data: boy }, { name: 'birch-intro-girl.png', data: girl })

  // choix GARÇON / FILLE (table {texte, 0} x2) et listes de noms par défaut (20 + 20), pointées depuis le code
  let genderOptions: [string, string] | null = null
  const lists: { at: number; names: string[] }[] = []
  for (let p = lo & ~3; p < hi; p += 4) {
    const v = r.u32(p)
    if (!r.isPtr(v) || (v & 3) !== 0) continue
    const t = r.off(v)
    if (!genderOptions && r.u32(t + 4) === 0 && r.u32(t + 12) === 0) {
      const a = textAt(r, r.u32(t))
      const b = textAt(r, r.u32(t + 8))
      if (a && b && NAME.test(a) && NAME.test(b)) genderOptions = [a, b]
    }
    if (!lists.some((l) => l.at === t)) {
      const names = nameList(r, t, 24)
      if (names.length >= 16) lists.push({ at: t, names })
    }
  }
  lists.sort((a, b) => a.at - b.at)
  if (!genderOptions || lists.length < 2) return null
  const boyNames = lists[0].names.slice(0, (lists[1].at - lists[0].at) / 4)
  const girlNames = lists[1].names

  // le jeu remplace {RIVAL} par le nom du dresseur de l'autre sexe : celui des combats du rival, même image
  const trainers = extractTrainers(r) ?? []
  const rivalNames = picOf.map((p) => mostCommon(trainers.filter((t) => t.pic === p && t.name).map((t) => t.name)) ?? '')
  return {
    texts,
    meta: { genderOptions, boyNames, girlNames, rivalNames: [rivalNames[0], rivalNames[1]], species, song },
    files
  }
}

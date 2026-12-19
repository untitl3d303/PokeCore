import { decompressLz77 } from '@shared/lz77'
import { findRuns, lzSize } from './gbaBattle'
import type { OakIntroMeta } from '@shared/api'
import type { Reader } from './gbaMaps'
import { chr, decode } from './gbaText'
import { encodePngRgba } from './pngRgba'
import { extractOakScene } from './gbaOakScene'

// Discours d'ouverture du Prof. : textes, images et réglages du décor lus dans la ROM du joueur
// (code du discours, voir gbaOakScene.ts) ; ils restent dans son cache. Rien n'est commité.

export interface OakIntroData {
  texts: string[] // les 12 textes du discours, dans l'ordre où ils sont rangés dans la ROM
  meta: OakIntroMeta
  files: { name: string; data: Buffer }[]
}

const SPEECH_STRINGS = 12
// Début du discours, par langue (fragments sans accent, juste pour retrouver l'endroit dans la ROM).
// Le 2e mot est une suite du premier texte : d'autres textes du jeu (« Hello, there! » d'un PNJ) commencent pareil.
const ANCHORS: [string, string][] = [
  ['Bien le bonjour', 'Bienvenue'],
  ['Hello, there', 'Welcome to the world']
]

export function encodeText(s: string): Buffer | null {
  const byChar = new Map<string, number>()
  for (let b = 0; b < 0xff; b++) {
    const c = chr(b)
    if (c !== undefined && !byChar.has(c)) byChar.set(c, b)
  }
  const out: number[] = []
  for (const ch of s) {
    const b = byChar.get(ch)
    if (b === undefined) return null
    out.push(b)
  }
  return Buffer.from(out)
}

export function stringStart(r: Reader, at: number): number {
  let o = at
  while (o > 0 && r.u8(o - 1) !== 0xff) o--
  return o
}

interface Speech {
  texts: string[]
  offs: number[]
}

function findSpeech(r: Reader): Speech | null {
  let best: Speech | null = null
  for (const [anchor, inside] of ANCHORS) {
    const needle = encodeText(anchor)
    if (!needle) continue
    let from = 0
    for (let tries = 0; tries < 40; tries++) {
      const hit = r.rom.indexOf(needle, from)
      if (hit < 0) break
      from = hit + 1
      let o = stringStart(r, hit)
      if (o !== hit) continue // le discours commence exactement par ce fragment
      const texts: string[] = []
      const offs: number[] = []
      for (let k = 0; k < SPEECH_STRINGS; k++) {
        const t = decode(r, o)
        if (t === null) break
        texts.push(t)
        offs.push(o)
        while (r.u8(o) !== 0xff) o++
        o++
      }
      // plusieurs textes du jeu commencent pareil : le bon est celui dont le premier texte est le plus long (plusieurs pages)
      if (texts.length === SPEECH_STRINGS && texts[0].includes(inside) && (!best || texts[0].length > best.texts[0].length)) best = { texts, offs }
    }
  }
  return best
}

export function pictureOf(r: Reader, pics: Map<number, number>, pals: Map<number, number>, tag: number): Buffer | null {
  const pic = pics.get(tag)
  const pal = pals.get(tag)
  if (pic === undefined || pal === undefined) return null
  const tiles = decompressLz77(r.rom, r.off(pic))
  const pb = decompressLz77(r.rom, r.off(pal))
  const colors: number[] = []
  for (let c = 0; c < 16; c++) colors.push(pb[c * 2] | (pb[c * 2 + 1] << 8))
  const rgba = Buffer.alloc(64 * 64 * 4)
  for (let t = 0; t < 64; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const byte = tiles[t * 32 + y * 4 + (x >> 1)] ?? 0
        const ci = x & 1 ? byte >> 4 : byte & 15
        const px = (t % 8) * 8 + x
        const py = Math.floor(t / 8) * 8 + y
        const o = (py * 64 + px) * 4
        const col = colors[ci]
        rgba[o] = Math.round(((col & 31) * 255) / 31)
        rgba[o + 1] = Math.round((((col >> 5) & 31) * 255) / 31)
        rgba[o + 2] = Math.round((((col >> 10) & 31) * 255) / 31)
        rgba[o + 3] = ci === 0 ? 0 : 255
      }
  return encodePngRgba(64, 64, rgba)
}

// Tables des images (étiquette -> pointeur) et des palettes de dresseurs, retrouvées par leur structure.
export function trainerPicTables(r: Reader): { pics: Map<number, number>; pals: Map<number, number> } {
  // Émeraude : certaines entrées (Sr. et Jr., Pokéfans, Wallace, triathlètes...) annoncent 0x1000 octets alors que l'image compressée n'en
  // fait que 0x800 : sans les accepter, la table se coupe en morceaux trop courts et ces dresseurs prennent l'image d'un monstre de même numéro.
  const picRuns = findRuns(r, 8, (p) => lzSize(r, r.u32(p)) === 0x800 && (r.u16(p + 4) === 0x800 || r.u16(p + 4) === 0x1000), 20)
  const palRuns = findRuns(r, 8, (p) => lzSize(r, r.u32(p)) === 0x20 && r.u16(p + 6) === 0, 20)
  const pics = new Map<number, number>()
  const pals = new Map<number, number>()
  for (const run of picRuns) for (let i = 0; i < run.len; i++) pics.set(r.u16(run.start + i * 8 + 6), r.u32(run.start + i * 8))
  for (const run of palRuns) for (let i = 0; i < run.len; i++) pals.set(r.u16(run.start + i * 8 + 4), r.u32(run.start + i * 8))
  return { pics, pals }
}

const NAME = /^[A-Z0-9ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜ.:' -]+$/
const WORDS = /^[A-Za-z0-9À-ÿ\s.,'’!?…-]+$/

// positions (alignées sur 4) des mots de la ROM qui valent ce pointeur : réserves de constantes du code
export function refsTo(r: Reader, off: number): number[] {
  const want = 0x08000000 + off
  const out: number[] = []
  for (let p = 0; p + 4 <= r.rom.length; p += 4) if (r.rom.readUInt32LE(p) === want) out.push(p)
  return out
}

export function textAt(r: Reader, v: number): string | null {
  if (!r.isPtr(v)) return null
  const t = decode(r, r.off(v))
  return t && t.length > 1 ? t : null
}

export function extractOakIntro(r: Reader): OakIntroData | null {
  const speech = findSpeech(r)
  if (!speech) return null
  const { texts, offs } = speech
  const refs = offs.map((o) => refsTo(r, o)[0] ?? -1)
  if (refs[0] < 0) return null
  // zone de code du discours : autour des réserves de constantes qui pointent sur ses textes
  const known = refs.filter((p) => p >= 0)
  const lo = Math.max(0, Math.min(...known) - 0x2000)
  const hi = Math.min(r.rom.length, Math.max(...known) + 0x1000)
  const scene = extractOakScene(r, lo, hi)
  // question garçon/fille : texte « ...? » chargé entre « parle-moi de toi » (4) et « Comment t'appelles-tu ? » (5), puis 2 mots courts
  let gender: OakIntroMeta['gender'] = null
  if (refs[4] >= 0 && refs[5] > refs[4]) {
    let question: string | null = null
    const options: string[] = []
    for (let p = refs[4] + 4; p < refs[5]; p += 4) {
      const t = textAt(r, r.u32(p))
      if (!t) continue
      if (!question && t.endsWith('?') && WORDS.test(t)) question = t
      else if (question && NAME.test(t) && t.length <= 12 && !options.includes(t)) options.push(t)
    }
    if (question && options.length === 2) gender = { question, options }
  }
  // listes de noms : tables de pointeurs vers des noms courts. Celles du joueur (garçon / fille) en ont 19,
  // celle du rival 4, avec des noms rangés au même endroit de la ROM.
  const tables: { names: string[]; at: number[] }[] = []
  for (let p = lo; p < hi; p += 4) {
    const v = r.u32(p)
    if (!r.isPtr(v) || (v & 3) !== 0 || tables.some((t) => t.at[0] === r.u32(r.off(v)))) continue
    const names: string[] = []
    const at: number[] = []
    for (let k = 0; k < 24; k++) {
      const q = r.u32(r.off(v) + k * 4)
      const t = textAt(r, q)
      if (!t || t.length > 10 || !NAME.test(t)) break
      names.push(t)
      at.push(q)
    }
    if (names.length >= 4) tables.push({ names, at })
  }
  const big = tables.filter((t) => t.names.length >= 16).flatMap((t) => t.at)
  const near = (q: number): boolean => big.some((b) => Math.abs(b - q) < 0x100)
  const rival = tables.find((t) => t.names.length === 4 && t.at.every(near))
  const rivalNames = rival?.names ?? []
  // 1re grande liste de noms du joueur : RED en tête dans Rouge Feu, GREEN dans Vert Feuille (seul le 1er nom sert)
  const playerNames = tables.find((t) => t.names.length >= 16)?.names ?? []
  // la ligne « nouveau nom » de la liste est rangée juste avant le premier nom
  let newName: string | null = null
  if (rival) {
    const first = r.off(rival.at[0])
    let o = first - 2
    if (r.u8(first - 1) === 0xff) {
      while (o > 0 && r.u8(o) !== 0xff && first - o < 16) o--
      newName = decode(r, o + 1)
    }
  }
  const files: OakIntroData['files'] = [...scene.files]
  return { texts, meta: { gender, rivalNames, playerNames, newName, species: scene.species, song: scene.song }, files }
}

// Mixeur à baies (Émeraude), images lues dans la ROM par structure (jamais d'adresse en dur) :
// - entrée : special DoBerryBlending (table gSpecials) ; sa grappe de code (romCluster) contient la fonction de chargement
//   de l'écran, reconnue par ses deux chargements de palette de fond (256 octets en 0, 32 octets en 128) ;
// - dans cette fonction, par ordre d'appel : décompressions LZ (centre en 256 couleurs, bordure, carte de la bordure),
//   copie de la carte du centre (1024 octets), palettes, puis 5 feuilles de sprites {données, taille, étiquette} (tailles connues
//   de la forme des images : flèche, étincelles, notes, chiffres, « Go ! ») et 2 palettes de sprites {données, étiquette}.
import { codeCluster } from '@shared/romCluster'
import { thumbCalls, type ThumbCall } from '@shared/romScan'
import { BLENDER_SHEET_SIZES, type BlenderMeta, type BlenderSheet } from '@shared/blenderTypes'
import { EM_DO_BERRY_BLENDING } from '@shared/blenderSpecials'
import { engineOf, type Reader } from './gbaMaps'
import { lzBytes } from './gbaRouletteCode'
import { BASE, isRom } from './gbaSpriteKit'
import { specialFunc } from './romSpecialScan'
import { readBlenderSounds, readBlenderTexts } from './gbaBlenderText'


const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const isLz = (r: Reader, v: number | null): v is number => isRom(r, v) && r.u8(r.off(v)) === 0x10 && (r.u32(r.off(v)) >>> 8) > 0x100

export interface BlenderCode {
  load: number // fonction de chargement de l'écran
  funcs: number[] // fonctions du fichier du jeu (autour du chargement)
  calls: ThumbCall[]
}

export function readBlenderCode(r: Reader): BlenderCode | null {
  if (engineOf(r) !== 'emerald') return null
  const f = specialFunc(r, EM_DO_BERRY_BLENDING)
  if (f === null) return null
  const cluster = codeCluster(r.rom, f + BASE)
  for (const fn of cluster.funcs) {
    const { calls } = thumbCalls(r.rom, fn, 600)
    const hasCenter = calls.some((k) => k.args[1] === 0 && k.args[2] === 0x100 && isRom(r, k.args[0]))
    const hasOuter = calls.some((k) => k.args[1] === 0x80 && k.args[2] === 0x20 && isRom(r, k.args[0]))
    if (hasCenter && hasOuter) return { load: fn, funcs: scanFuncs(r, fn - 0x800, fn + 0x7000), calls }
  }
  return null
}

// Toutes les fonctions de la zone du fichier (un « push {..., lr} » en début de fonction) : les rappels de sprites ne sont cités par aucun appel
function scanFuncs(r: Reader, from: number, to: number): number[] {
  const out: number[] = []
  for (let a = from & ~1; a < to; a += 2) if ((r.u16(a - BASE) & 0xff00) === 0xb500) out.push(a)
  return out
}

const colors = (r: Reader, ptr: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u16(r.off(ptr) + i * 2) & 0x7fff)

export function extractBlender(r: Reader): BlenderMeta | null {
  const code = readBlenderCode(r)
  if (!code) return null
  const { calls } = code
  const lz = [...new Set(calls.map((k) => k.args[0]).filter((a): a is number => isLz(r, a)))]
  const mapCall = calls.find((k) => k.args[0] === 2 && k.args[2] === 0x400 && isRom(r, k.args[1]))
  const centerPal = calls.find((k) => k.args[1] === 0 && k.args[2] === 0x100 && isRom(r, k.args[0]))
  const outerPal = calls.find((k) => k.args[1] === 0x80 && k.args[2] === 0x20 && isRom(r, k.args[0]))
  if (lz.length !== 3 || !mapCall || !centerPal || !outerPal) return null
  const [centerGfx, outerGfx, outerMap] = lz
  const tilesCenter = lzBytes(r, centerGfx)
  const tilesOuter = lzBytes(r, outerGfx)
  const mapOuter = lzBytes(r, outerMap)
  if (mapOuter.length !== 0x800 || tilesCenter.length % 64 !== 0 || tilesOuter.length % 32 !== 0) return null
  // feuilles de sprites : structure {données, taille, étiquette} dont la taille est une de celles des 5 images
  const sheets: Partial<Record<BlenderSheet, string>> = {}
  const palCalls: ThumbCall[] = []
  let sheetTarget = -1
  for (const k of calls) {
    const a = k.args[0]
    if (!isRom(r, a) || (a & 3) !== 0) continue
    const o = r.off(a)
    const [data, size, tag] = [r.u32(o), r.u16(o + 4), r.u16(o + 6)]
    if (!isRom(r, data)) continue
    const role = (Object.keys(BLENDER_SHEET_SIZES) as BlenderSheet[]).find((n) => BLENDER_SHEET_SIZES[n] === size)
    if (role && tag !== 0 && !sheets[role] && (sheetTarget < 0 || k.target === sheetTarget)) {
      sheets[role] = b64(r.rom.subarray(r.off(data), r.off(data) + size))
      sheetTarget = k.target
    } else if (tag === 0 && size > 0 && sheetTarget >= 0 && k.target !== sheetTarget && !isLz(r, data) && o + 8 <= r.rom.length && r.u16(o + 6) === 0) palCalls.push(k)
  }
  const palFrom = (k: ThumbCall | undefined): number[] | null => (k && isRom(r, k.args[0]) ? colors(r, r.u32(r.off(k.args[0])), 16) : null)
  // palettes de sprites : les 2 appels qui suivent les feuilles (flèche d'abord, puis le reste)
  const pals = palCalls.filter((k) => k.at > calls.filter((c) => c.target === sheetTarget).slice(-1)[0].at)
  const arrowPal = palFrom(pals[0])
  const miscPal = palFrom(pals[1])
  const texts = readBlenderTexts(r, code)
  const se = readBlenderSounds(r, code)
  if (Object.keys(sheets).length !== 5 || !arrowPal || !miscPal || !texts) return null
  return {
    center: { tiles: b64(tilesCenter), map: b64(r.rom.subarray(r.off(mapCall.args[1]!), r.off(mapCall.args[1]!) + 0x400)), pal: colors(r, centerPal.args[0]!, 128) },
    outer: { tiles: b64(tilesOuter), map: b64(mapOuter), pal: colors(r, outerPal.args[0]!, 16) },
    sheets: sheets as Record<BlenderSheet, string>,
    pals: { arrow: arrowPal, misc: miscPal },
    texts,
    se
  }
}

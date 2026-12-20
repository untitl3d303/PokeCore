// Scène du téléphérique (Émeraude, special CableCar) lue dans la ROM : la fonction de chargement de la scène (une machine à
// états appelée à chaque image, retrouvée dans la grappe de code du special) est exécutée à l'émulateur Thumb, tous les appels
// remplacés ; on lit leurs arguments :
// - 3 feuilles de sprites compressées {données, taille, tag} (cabine 0x800, porte 0x40, câble 0x80) et la palette des sprites ;
// - 4 tables d'écran compressées dans l'ordre sol, arbres, montagnes, poteau ; la 5e (haut du poteau) est non compressée,
//   passée en clair à la copie de l'étape 6 ; les tuiles des décors (compressées) et leur palette (4 × 16 couleurs) ;
// - la chanson du trajet : appel de fondu de musique (numéro, 1) de l'étape 8.
// L'allocation de la scène (grande structure) rend une adresse de RAM valide pour que le code puisse y ranger ses pointeurs.
import { Cpu, Memory } from '@shared/thumb'
import { codeCluster } from '@shared/romCluster'
import { decompressLz77 } from '@shared/lz77'
import { EM_CABLE_CAR } from '@shared/hoennScenes'
import { WEATHER } from '@shared/weather'
import { encodePngRgba } from './png'
import { colors, drawSprite } from './gbaSpriteKit'
import { specialFunc } from './romSpecialScan'
import type { CableCarMeta } from '@shared/cableCarScene'
import type { Reader } from './gbaMaps'

const BASE = 0x08000000
const STATES = 10
const FAKE = 0x02010000

interface Call {
  state: number
  addr: number
  r: number[]
}

function runLoader(r: Reader, fn: number): Call[] | null {
  const mem = new Memory(r.rom)
  const cpu = new Cpu(mem)
  const calls: Call[] = []
  let state = 0
  let fake = 0
  cpu.hook = (addr, c) => {
    if (addr === (fn & ~1)) return false
    const rec = [c.r[0], c.r[1], c.r[2], c.r[3]]
    calls.push({ state, addr, r: rec })
    // 1re grosse demande de mémoire (structure de la scène) : adresse valide ; décompressions : un tampon distinct chacune
    if (state === 0 && fake === 0 && rec[0] >= 0x1000 && rec[0] <= 0x8000) {
      fake = 1
      c.r[0] = FAKE
    } else if (state === 2 && r.isPtr(rec[0]) && r.isPtr(r.u32(r.off(rec[0]))) === false && r.rom[r.off(rec[0])] === 0x10) c.r[0] = FAKE + 0x8000 + calls.length * 0x400
    else c.r[0] = 0
    return true
  }
  try {
    for (state = 0; state < STATES; state++) {
      // l'étape 5 attend les sprites de cendres : on pose la météo « cendres » (3e octet de la structure de la scène) pour passer
      if (state === 5) mem.w8(FAKE + 2, WEATHER.volcanicAsh)
      cpu.call(fn | 1, [], 200000)
    }
  } catch {
    return null
  }
  return calls
}

const isLz = (r: Reader, p: number): boolean => r.isPtr(p) && r.rom[r.off(p)] === 0x10
const lz = (r: Reader, p: number): Uint8Array => decompressLz77(r.rom, r.off(p))
const u16s = (b: Uint8Array): number[] => Array.from({ length: b.length >> 1 }, (_, i) => b[i * 2] | (b[i * 2 + 1] << 8))

export function readCableCarScene(r: Reader): { meta: CableCarMeta; files: { name: string; data: Buffer }[] } | null {
  const f = specialFunc(r, EM_CABLE_CAR)
  if (f === null) return null
  const cl = codeCluster(r.rom, BASE + f)
  for (const fn of cl.funcs) {
    const calls = runLoader(r, fn)
    const got = calls ? readCalls(r, calls) : null
    if (got) return got
  }
  return null
}

function readCalls(r: Reader, calls: Call[]): { meta: CableCarMeta; files: { name: string; data: Buffer }[] } | null {
  const inState = (s: number): Call[] => calls.filter((c) => c.state === s)
  // feuilles de sprites : 3 appels consécutifs de l'étape 2 dont r0 pointe {données LZ, taille, tag}
  const s2 = inState(2)
  const sheets = s2.filter((c) => r.isPtr(c.r[0]) && isLz(r, r.u32(r.off(c.r[0]))))
  if (sheets.length !== 3) return null
  const sizes = sheets.map((c) => r.u16(r.off(c.r[0]) + 4))
  if (sizes.join() !== [0x800, 0x40, 0x80].join()) return null
  const palCall = s2.find((c) => r.isPtr(c.r[0]) && !isLz(r, r.u32(r.off(c.r[0]))) && r.isPtr(r.u32(r.off(c.r[0]))) && !sheets.includes(c))
  const maps = s2.filter((c) => isLz(r, c.r[0]))
  const gfx = s2.find((c) => c.r[1] !== 0 && isLz(r, c.r[1]))
  if (!palCall || maps.length !== 4 || !gfx) return null
  const spritePal = colors(r, r.u32(r.off(palCall.r[0])))
  const [ground, trees, mountains, pole] = maps.map((c) => u16s(lz(r, c.r[0])))
  const tiles = lz(r, gfx.r[1])
  // palette des décors : LoadPalette(source, 0, 4 × 32 octets)
  const bgPal = calls.find((c) => c.state === 3 && r.isPtr(c.r[0]) && c.r[2] === 0x80)
  // haut du poteau : copie de l'étape 6 dans le décor 3 d'une table non compressée
  const top = calls.find((c) => c.state === 6 && c.r[0] === 3 && r.isPtr(c.r[1]) && !isLz(r, c.r[1]))
  const song = calls.find((c) => c.state === 8 && c.r[1] === 1 && c.r[0] > 1 && c.r[0] < 1000)
  if (!bgPal || !top || !song) return null
  if (ground.length < 0xb4 || trees.length < 32 * 15 || mountains.length < 30 * 20 || pole.length < 60) return null
  const pal = colors(r, bgPal.r[0])
  const count = tiles.length >> 5
  const rows = Math.ceil(count / 16)
  const tw = 128
  const th = rows * 8 * 4
  const bg = Buffer.alloc(tw * th * 4)
  for (let p = 0; p < 4; p++)
    for (let t = 0; t < count; t++) {
      const sub = bg.subarray(((p * rows + Math.floor(t / 16)) * 8 * tw + (t % 16) * 8) * 4)
      drawSprite(sub, tw, 0, tiles, t, 8, 8, pal.length >= 64 ? colors16(pal, p) : colors16(readPal(r, bgPal.r[0]), p))
    }
  const spr = Buffer.alloc(64 * 88 * 4)
  const sd = sheets.map((c) => lz(r, r.u32(r.off(c.r[0]))))
  drawSprite(spr, 64, 0, sd[0], 0, 64, 64, spritePal)
  drawSprite(spr.subarray(64 * 64 * 4), 64, 0, sd[1], 0, 16, 8, spritePal)
  drawSprite(spr.subarray(64 * 72 * 4), 64, 0, sd[2], 0, 16, 16, spritePal)
  const topMap = Array.from({ length: 10 }, (_, i) => r.u16(r.off(top.r[1]) + i * 2))
  const meta: CableCarMeta = {
    song: song.r[0],
    backdrop: readPal(r, bgPal.r[0])[0] & 0x7fff,
    tilesFile: 'cablecar-tiles.png',
    tilesRows: rows,
    spritesFile: 'cablecar-sprites.png',
    ground,
    trees,
    mountains,
    pole,
    top: topMap
  }
  return { meta, files: [{ name: meta.tilesFile, data: encodePngRgba(tw, th, bg) }, { name: meta.spritesFile, data: encodePngRgba(64, 88, spr) }] }
}

// 64 couleurs (4 palettes de 16) à partir d'un pointeur ROM
const readPal = (r: Reader, ptr: number): number[] => Array.from({ length: 64 }, (_, i) => r.u16(r.off(ptr) + i * 2) & 0x7fff)
const colors16 = (all: number[], p: number): number[] => all.slice(p * 16, p * 16 + 16)

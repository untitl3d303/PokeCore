// Pluie, orage et averse (Émeraude, météos 3, 5 et 13) lues dans la ROM.
// - Feuille de la pluie : structure {données, taille, étiquette} lue par le chargeur appelé en premier par la fonction main de la pluie ;
//   gabarit de sprite (même étiquette) qui donne les animations ; palette des sprites météo (la même que le brouillard).
// - Vitesses [normal, averse] : table lue par la fonction de mouvement d'une goutte (rappel du gabarit) ; durée de chute et
//   attente : table suivante, citée par la fonction qui tire la position d'une goutte (graine, multiplicateur et ajout du
//   générateur sont les constantes de cette fonction).
// - Nombre de gouttes et délai entre deux gouttes : octets écrits par les fonctions d'initialisation de la pluie, de l'orage et de l'averse.
// - Éclairs : appels de la fonction main de l'orage (cran de l'éclair, cran de repos, fondu, attentes du tonnerre, bruitages).
import { blTargets, functionStart, romLiterals, thumbCalls } from '@shared/romScan'
import type { WeatherRain, WeatherRainSheet, WeatherThunder } from '@shared/weather'
import { drawSprite } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'

const BASE = 0x08000000

export interface RainRaw {
  sheet: WeatherRainSheet
  png: { w: number; h: number; data: Buffer }
}

const romData = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length && (v & 1) === 0

// Animations : suite d'images {image s16 (numéro de tuile), durée u8} jusqu'à la fin (-1) ou au saut (-2 : boucle).
function readAnim(r: Reader, ptr: number): { frames: { frame: number; wait: number }[]; loop: boolean } | null {
  const o = r.off(ptr)
  const frames: { frame: number; wait: number }[] = []
  for (let i = 0; i < 8; i++) {
    const v = (r.u16(o + i * 4) << 16) >> 16
    if (v === -1) return frames.length ? { frames, loop: false } : null
    if (v === -2) return frames.length ? { frames, loop: true } : null
    if (v < 0 || v % 8 !== 0 || r.u8(o + i * 4 + 2) === 0) return null
    frames.push({ frame: v / 8, wait: r.u8(o + i * 4 + 2) })
  }
  return null
}

export function readRain(r: Reader, main: number, palette: number[] | null): RainRaw | null {
  if (!palette) return null
  const targets = blTargets(r.rom, main, 40)
  if (targets.length < 2) return null
  const [load, create] = targets
  // feuille : {données, taille multiple de 0x100, étiquette}
  let sheet: { data: number; size: number; tag: number } | null = null
  for (const p of romLiterals(r.rom, load, 40)) {
    if (!romData(r, p)) continue
    const o = r.off(p)
    const data = r.u32(o)
    const size = r.u16(o + 4)
    if (romData(r, data) && size >= 0x100 && size <= 0x2000 && size % 0x100 === 0) sheet = { data, size, tag: r.u16(o + 6) }
  }
  if (!sheet) return null
  // gabarit : même étiquette de tuiles, palette météo ; ses animations (chute, éclaboussure, grosse éclaboussure)
  let tpl: number | null = null
  for (const p of romLiterals(r.rom, create, 60)) {
    if (romData(r, p) && r.u16(r.off(p)) === sheet.tag && r.u16(r.off(p) + 2) !== 0xffff) tpl = r.off(p)
  }
  if (tpl === null) return null
  const animTable = r.u32(tpl + 8)
  if (!romData(r, animTable)) return null
  const anims = [0, 1, 2].map((i) => readAnim(r, r.u32(r.off(animTable) + i * 4)))
  if (anims.some((a) => !a)) return null
  // vitesses : table citée par le rappel du gabarit ; 2 lignes de 2 s16, l'averse va plus vite et vers la gauche
  const callback = r.u32(tpl + 20)
  let moveAt: number | null = null
  for (const p of romLiterals(r.rom, callback, 80)) {
    if (!romData(r, p)) continue
    const o = r.off(p)
    const s16 = (k: number): number => (r.u16(o + k * 2) << 16) >> 16
    if (s16(0) < 0 && s16(1) > 0 && s16(2) < s16(0) && s16(3) > s16(1) && s16(3) < 0x400) moveAt = o
  }
  if (moveAt === null) return null
  const move = [[0, 1], [2, 3]].map(([a, b]) => [(r.u16(moveAt! + a * 2) << 16) >> 16, (r.u16(moveAt! + b * 2) << 16) >> 16])
  // durées : table juste derrière, citée par une fonction du même fichier qui contient aussi le générateur de la position
  const fallAt = moveAt + 8
  const fall = [[0, 1], [2, 3]].map(([a, b]) => [r.u16(fallAt + a * 2), r.u16(fallAt + b * 2)])
  if (fall.some(([n, w]) => n < 2 || n > 60 || w < 1 || w > 60)) return null
  let startFn: number | null = null
  const lo = (callback & ~1) - BASE - 0x400
  for (let o = Math.max(0, lo); o < lo + 0xa00 && startFn === null; o += 4) if (r.u32(o) === BASE + fallAt) startFn = functionStart(r.rom, BASE + o)
  if (startFn === null) return null
  const lits = romLiterals(r.rom, startFn, 60).filter((v) => !romData(r, v) && v >>> 24 !== 2 && v >>> 24 !== 3 && v >>> 24 !== 8)
  const mul = lits.find((v) => v > 0x10000)
  const seed = lits.find((v) => v > 0 && v < 0x1000)
  const add = lits.find((v) => v > 0x1000 && v < 0x10000)
  if (mul === undefined || seed === undefined || add === undefined) return null
  // image : n images 16 x 32 (8 tuiles chacune) l'une sous l'autre
  const frames = sheet.size / 0x100
  const bytes = r.rom.subarray(r.off(sheet.data), r.off(sheet.data) + sheet.size)
  const data = Buffer.alloc(16 * 32 * frames * 4)
  for (let f = 0; f < frames; f++) drawSprite(data, 16, 0, bytes, f * 8, 16, 32, palette, f * 32)
  return {
    sheet: { png: 'weather-rain.png', frames, move, fall, anims: anims as WeatherRainSheet['anims'], seed, mul, add },
    png: { w: 16, h: 32 * frames, data }
  }
}

// Gouttes visibles et délai entre deux gouttes : octets écrits à l'initialisation (rain, orage, averse) ; le nombre est le seul
// à différer entre les trois, le délai le seul qui vaut plus pour la pluie que pour les deux autres.
export function rainEffects(writes: Map<number, number>[], rain: number, thunder: number, downpour: number): Record<number, WeatherRain> | null {
  const w = [writes[rain], writes[thunder], writes[downpour]]
  if (w.some((m) => !m)) return null
  const at = (f: (a: number, b: number, c: number) => boolean): number | undefined => [...w[0].keys()].find((k) => w.every((m) => m.has(k)) && f(w[0].get(k)!, w[1].get(k)!, w[2].get(k)!))
  const countAt = at((a, b, c) => a !== b && b !== c && a !== c && a < b && b < c)
  const delayAt = at((a, b, c) => a > b && b === c)
  const downAt = at((a, b, c) => a === 0 && b === 0 && c === 1)
  if (countAt === undefined || delayAt === undefined || downAt === undefined) return null
  const make = (i: number, thunderOn: boolean): WeatherRain => ({ drops: w[i].get(countAt)!, delay: w[i].get(delayAt)!, downpour: w[i].get(downAt) === 1, thunder: thunderOn })
  return { [rain]: make(0, false), [thunder]: make(1, true), [downpour]: make(2, true) }
}

// Éclairs : la fonction main de l'orage appelle (dans l'ordre) le bruitage du tonnerre, puis la teinte « éclair » (cran, puis cran de
// repos), le fondu de retour (cran de départ, cran d'arrivée, délai) et l'attente du tonnerre (court, long).
export function readThunder(r: Reader, main: number): WeatherThunder | null {
  const calls = thumbCalls(r.rom, main, 700).calls
  if (!calls.length) return null
  const sound = thumbCalls(r.rom, calls[0].target, 200).calls.filter((c) => c.args[0] !== null && c.args[0] < 0x200)
  const sounds = sound.length >= 2 && sound[sound.length - 1].target === sound[sound.length - 2].target ? [sound[sound.length - 2].args[0]!, sound[sound.length - 1].args[0]!] : null
  const fade = calls.find((c) => c.args[0] !== null && c.args[1] !== null && c.args[2] !== null && c.args[0] > c.args[1] && c.args[2] > 0 && c.args[2] < 60)
  if (!sounds || !fade) return null
  const flash = fade.args[0]!
  const base = fade.args[1]!
  const delay = fade.args[2]!
  // attentes : appels de même cible à un seul argument ; les deux valeurs distinctes sont le court puis le long
  const waits = calls.filter((c) => c.args[0] !== null && c.args[0] !== flash && c.args[0] !== base && c.args[0] >= 10 && c.args[0] <= 200).map((c) => c.args[0]!)
  if (waits.length < 2 || waits[0] >= waits[1]) return null
  return { flash, base, fadeDelay: delay, waits: [waits[0], waits[1]], sounds }
}

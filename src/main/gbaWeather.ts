// Météo du terrain lue dans la ROM (Rouge Feu, Vert Feuille, Émeraude ; même forme dans les trois).
// - Table des fonctions météo : 15 × {initVars, main, initAll, finish} (pointeurs Thumb), précédée du pointeur de l'état
//   météo en RAM ; météo 6 (brouillard) et 10 (sous-marin) partagent les mêmes fonctions. Suivie de 4 fonctions d'état
//   des palettes puis des 32 types de palette (0 aucun effet, 1 normal, 2 « alt » : 16 décors puis 16 sprites).
// - Tables de teinte (gamma) : construites au démarrage de la météo par une fonction qui lit les types de palette ;
//   exécutée dans l'émulateur Thumb, on lit les 2 × 19 × 32 octets écrits (normal puis alt).
// - Teinte visée et délai par météo : initVars exécutée, octets écrits dans l'état météo.
// - Brouillard : main exécutée (appels hors du code météo remplacés) : feuille de sprite (pile), gabarit, coefficients de
//   transparence visés (l'appel dont les arguments changent quand la météo en cours vaut 6) ; couleur d'éclaircissement
//   des sprites dans le brouillard (appel BlendPalette(_, 16, coef, couleur) du code météo).
// - Cases météo (Émeraude) : table {météo u8, fonction} ; la fonction appelle SetWeather(n). Rouge Feu : fonctions vides.
import { Cpu, Memory } from '@shared/thumb'
import { functionStart, thumbCalls } from '@shared/romScan'
import { WEATHER, type WeatherData, type WeatherEffect } from '@shared/weather'
import { encodePngRgba } from './png'
import { colors, drawSprite, readTemplate } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'
import { readSandstorm } from './gbaSandstorm'
import { readAsh } from './gbaAsh'
import { readClouds } from './gbaClouds'
import { readBubbles } from './gbaBubbles'
import { readDrought } from './gbaDrought'
import { rainEffects, readRain, readThunder } from './gbaRain'

const BASE = 0x08000000
const COUNT = 15
const isThumb = (r: Reader, v: number): boolean => (v & 1) === 1 && r.isPtr(v)

interface Table {
  at: number // décalage ROM de la table
  state: number // adresse RAM de l'état météo
  funcs: number[][] // [météo][initVars, main, initAll, finish] (adresses avec bit Thumb)
  palTypes: number // décalage ROM des 32 types de palette
}

export function findWeatherTable(r: Reader): Table | null {
  for (let o = 4; o + 16 * (COUNT + 1) + 48 < r.rom.length; o += 4) {
    const state = r.u32(o - 4)
    if (state >>> 24 !== 2) continue
    const e = (i: number, d: number): number => r.u32(o + i * 16 + d)
    if (!isThumb(r, e(0, 0)) || e(0, 0) !== e(0, 8) || e(6, 0) !== e(10, 0)) continue
    let ok = true
    for (let i = 0; i <= COUNT && ok; i++) for (let d = 0; d < 16; d += 4) if (!isThumb(r, e(i, d))) ok = false
    if (!ok) continue
    const palTypes = o + (COUNT + 1) * 16
    if (e(COUNT, 8) !== e(COUNT, 12)) continue // 2 dernières fonctions d'état des palettes : « ne rien faire »
    if (!Array.from(r.rom.subarray(palTypes, palTypes + 32)).every((b) => b <= 2)) continue
    const funcs = Array.from({ length: COUNT }, (_, i) => [0, 4, 8, 12].map((d) => e(i, d)))
    return { at: o, state, funcs, palTypes }
  }
  return null
}

// Mémoire qui note les octets écrits dans une zone.
class LogMemory extends Memory {
  writes = new Map<number, number>()
  constructor(rom: Uint8Array, private lo: number, private hi: number) {
    super(rom)
  }
  w8(a: number, v: number): void {
    super.w8(a, v)
    if (a >= this.lo && a < this.hi) this.writes.set(a, v & 255)
  }
}

// Bornes du code météo (toutes les fonctions de la table, avec une marge).
export function codeRange(t: Table): [number, number] {
  const all = t.funcs.flat()
  return [(Math.min(...all) & ~1) - 0x1000, (Math.max(...all) & ~1) + 0x2000]
}

// Fonction qui construit les tables de teinte : la seule dont le pool de constantes pointe sur les types de palette.
function gammaBuilder(r: Reader, t: Table): number | null {
  const want = t.palTypes + BASE
  for (let o = 0; o + 4 <= r.rom.length; o += 4) {
    if (r.u32(o) !== want) continue
    const f = functionStart(r.rom, BASE + o)
    if (f !== null) return f
  }
  return null
}

function readGamma(r: Reader, t: Table): { gamma: number[][]; alt: number[][] } | null {
  const f = gammaBuilder(r, t)
  if (f === null) return null
  const mem = new LogMemory(r.rom, t.state, t.state + 0x1000)
  const cpu = new Cpu(mem)
  cpu.hook = (addr) => addr !== (f & ~1) && false
  try {
    cpu.call(f | 1, [], 2000000)
  } catch {
    return null
  }
  const addrs = [...mem.writes.keys()].sort((a, b) => a - b)
  if (addrs.length < 2 * 19 * 32) return null
  const start = addrs[0]
  const row = (base: number, i: number): number[] => Array.from({ length: 32 }, (_, v) => mem.r8(base + i * 32 + v))
  const gamma = Array.from({ length: 19 }, (_, i) => row(start, i))
  const alt = Array.from({ length: 19 }, (_, i) => row(start + 19 * 32, i))
  // contrôle : valeurs de 0 à 31 ; 1re ligne « alt » = identité (aucune teinte)
  if (![...gamma, ...alt].every((l) => l.every((v) => v <= 31))) return null
  if (!alt[0].every((v, i) => v === i)) return null
  return { gamma, alt }
}

// initVars de chaque météo : octets écrits dans l'état météo.
function initWrites(r: Reader, t: Table): Map<number, number>[] {
  return t.funcs.map(([init]) => {
    const mem = new LogMemory(r.rom, t.state, t.state + 0x1000)
    const cpu = new Cpu(mem)
    const [lo, hi] = codeRange(t)
    cpu.hook = (addr, c) => {
      if (addr === (init & ~1) || (addr >= lo && addr < hi)) return false
      c.r[0] = 0
      return true
    }
    try {
      cpu.call(init, [], 20000)
    } catch {
      // fonction illisible : rien d'écrit
    }
    return mem.writes
  })
}

interface Call {
  target: number
  args: number[]
}

// Exécute la fonction main du brouillard ; currWeatherAt = octet de l'état mis à 6 (ou -1).
function runFogMain(r: Reader, t: Table, main: number, currWeatherAt: number): { calls: Call[]; reads: Set<number> } {
  const reads = new Set<number>()
  const lo0 = t.state
  class ReadMemory extends Memory {
    r8(a: number): number {
      if (a >= lo0 && a < lo0 + 0x1000) reads.add(a)
      return super.r8(a)
    }
  }
  const mem = new ReadMemory(r.rom)
  if (currWeatherAt >= 0) mem.w8(currWeatherAt, WEATHER.fogHorizontal)
  const cpu = new Cpu(mem)
  const [lo, hi] = codeRange(t)
  const calls: Call[] = []
  let sprite = 0
  cpu.hook = (addr, c) => {
    if (addr === (main & ~1)) return false
    calls.push({ target: addr, args: [c.r[0], c.r[1], c.r[2], c.r[3]] })
    if (addr >= lo && addr < hi) return false
    c.r[0] = r.isPtr(c.r[0]) && (c.r[0] & 1) === 0 && readTemplate(r, c.r[0]) ? sprite++ : 0
    return true
  }
  try {
    cpu.call(main, [], 200000)
  } catch {
    // brouillard illisible
  }
  return { calls, reads }
}

type FogRaw = Omit<NonNullable<WeatherEffect['fog']>, 'tint' | 'tintCoef'> & { data: Buffer }

function readFog(r: Reader, t: Table, palette: number[] | null): FogRaw | null {
  const main = t.funcs[WEATHER.fogHorizontal][1]
  const base = runFogMain(r, t, main, -1)
  // octet « météo en cours » : celui lu qui, mis à 6, change les arguments d'un appel
  let blend: { eva: number; evb: number; step: number } | null = null
  for (const at of base.reads) {
    const alt = runFogMain(r, t, main, at)
    if (alt.calls.length !== base.calls.length) continue
    const k = alt.calls.findIndex((c, i) => c.target === base.calls[i].target && c.args.slice(0, 3).some((v, j) => v !== base.calls[i].args[j]))
    if (k < 0) continue
    const a = alt.calls[k].args
    if (a[0] > 16 || a[1] > 16 || a[2] > 16) continue
    blend = { eva: a[0], evb: a[1], step: a[2] }
    break
  }
  // gabarit (pointeur ROM vers un SpriteTemplate) et feuille : 1er appel dont r0 pointe sur la pile vers {données ROM, 0x800}
  const tplCall = base.calls.find((c) => r.isPtr(c.args[0]) && (c.args[0] & 1) === 0 && readTemplate(r, c.args[0]))
  const sprites = base.calls.filter((c) => tplCall && c.target === tplCall.target).length
  const tpl = tplCall ? readTemplate(r, tplCall.args[0]) : null
  const sheet = readStackSheet(r, t, main)
  if (!blend || !tpl || !sheet || !palette) return null
  const w = tpl.w
  const h = tpl.h
  const rgba = Buffer.alloc(w * h * 4)
  drawSprite(rgba, w, 0, r.rom.subarray(r.off(sheet.data), r.off(sheet.data) + sheet.size), tpl.tile, w, h, palette)
  return { png: 'weather-fog.png', w, h, sprites, ...blend, data: rgba }
}

// Feuille du brouillard : struct SpriteSheet construite sur la pile puis passée à LoadSpriteSheet : on relance main
// en remplaçant chaque appel hors du code météo et on lit {données, taille} à l'adresse de pile reçue en r0.
function readStackSheet(r: Reader, t: Table, main: number): { data: number; size: number } | null {
  const mem = new Memory(r.rom)
  const cpu = new Cpu(mem)
  const [lo, hi] = codeRange(t)
  let found: { data: number; size: number } | null = null
  cpu.hook = (addr, c) => {
    if (addr === (main & ~1)) return false
    if (!found && c.r[0] >>> 24 === 3) {
      const data = mem.r32(c.r[0])
      const size = mem.r16(c.r[0] + 4)
      if (r.isPtr(data) && size > 0 && size <= 0x4000) found = { data, size }
    }
    if (addr >= lo && addr < hi) return false
    c.r[0] = 0
    return true
  }
  try {
    cpu.call(main, [], 200000)
  } catch {
    // rien
  }
  return found
}

// Couleur d'éclaircissement des sprites dans le brouillard : BlendPalette(_, 16, coef, couleur) dans le code météo.
function fogTint(r: Reader, t: Table): { coef: number; color: number } | null {
  const [lo, hi] = codeRange(t)
  for (let o = lo - BASE; o < hi - BASE; o += 2) {
    if ((r.u16(o) & 0xff00) !== 0xb500) continue // push {.., lr}
    for (const c of thumbCalls(r.rom, BASE + o, 200).calls) {
      const [, n, coef, color] = c.args
      if (n === 16 && coef !== null && coef > 0 && coef < 16 && color !== null && color > 0 && color <= 0x7fff) return { coef, color }
    }
  }
  return null
}

// Palette des sprites météo : StartWeather (appelle la fonction des teintes) la copie par CpuCopy32 (CpuSet, 8 mots).
function weatherPalette(r: Reader, t: Table): number[] | null {
  const g = gammaBuilder(r, t)
  if (g === null) return null
  const [lo, hi] = codeRange(t)
  for (let o = lo - BASE; o < hi - BASE; o += 2) {
    if ((r.u16(o) & 0xff00) !== 0xb500) continue
    const { calls } = thumbCalls(r.rom, BASE + o, 200)
    if (!calls.some((c) => c.target === (g & ~1))) continue
    const cp = calls.find((c) => c.args[2] === 0x04000008 && c.args[0] !== null && r.isPtr(c.args[0]))
    if (cp) return colors(r, cp.args[0]!)
  }
  return null
}

// Cycles de la Route 119 et de la Route 123 (Émeraude) : 2 tables de 4 octets l'une derrière l'autre, jour 0 à 3 =
// beau, pluie, orage, pluie (Route 119) puis beau, beau, pluie, beau (Route 123). Motif d'octets unique dans la ROM,
// confirmé par un pointeur du code (TranslateWeatherNum) vers la 1re table. Rouge Feu : absentes.
export function weatherCycles(r: Reader): number[][] | undefined {
  const W = WEATHER
  const pat = [W.sunny, W.rain, W.thunderstorm, W.rain, W.sunny, W.sunny, W.rain, W.sunny]
  const hits: number[] = []
  for (let i = 0; i + 8 <= r.rom.length; i++) if (pat.every((v, k) => r.rom[i + k] === v)) hits.push(i)
  if (hits.length !== 1) return undefined
  const at = hits[0]
  let pointed = false
  for (let o = 0; o + 4 <= r.rom.length && !pointed; o += 4) pointed = r.u32(o) === BASE + at
  return pointed ? [pat.slice(0, 4), pat.slice(4)] : undefined
}

// Cases météo (Émeraude) : 13 × {météo u8, 3 octets nuls, fonction} ; fonction = SetWeather(n) (Rouge Feu : vide).
function coordWeather(r: Reader, t: Table): Record<number, number> {
  const [lo, hi] = codeRange(t)
  for (let o = 0; o + 13 * 8 <= r.rom.length; o += 4) {
    let ok = true
    const ids: number[] = []
    for (let i = 0; i < 13 && ok; i++) {
      const id = r.u32(o + i * 8)
      const f = r.u32(o + i * 8 + 4)
      if (id === 0 || id > 31 || !isThumb(r, f) || (ids.length && id <= ids[ids.length - 1])) ok = false
      ids.push(id)
    }
    if (!ok || ids[0] !== 1) continue
    const out: Record<number, number> = {}
    for (let i = 0; i < 13; i++) {
      const f = r.u32(o + i * 8 + 4)
      const call = thumbCalls(r.rom, f, 40).calls[0]
      const n = call?.args[0]
      if (call && call.target >= lo && call.target < hi + 0x10000 && n !== null && n !== undefined && n < 32) out[ids[i]] = n
    }
    return out
  }
  return {}
}

export function extractWeather(r: Reader): { data: WeatherData; files: { name: string; data: Buffer }[] } | null {
  const t = findWeatherTable(r)
  if (!t) return null
  const g = readGamma(r, t)
  if (!g) return null
  const writes = initWrites(r, t)
  // teinte visée : octet écrit à 3 par l'ombre (11) ; délai : octet écrit à 20 par l'ombre
  const shade = writes[WEATHER.shade]
  const targetAt = [...shade].find(([, v]) => v === 3)?.[0]
  const delayAt = [...shade].find(([, v]) => v === 20)?.[0]
  if (targetAt === undefined) return null
  const effects: Record<number, WeatherEffect> = {}
  writes.forEach((w, i) => {
    const gammaTarget = w.get(targetAt) ?? 0
    const stepDelay = delayAt !== undefined ? (w.get(delayAt) ?? 0) : 0
    if (gammaTarget || stepDelay) effects[i] = { gammaTarget, stepDelay }
  })
  // dans le brouillard, seules les palettes des petits effets (herbe, ombres...) chargées pendant le fondu sont éclaircies :
  // ni le brouillard lui-même, ni les personnages (sinon tout l'écran devient presque blanc)
  const tint = fogTint(r, t)
  const raw = weatherPalette(r, t)
  const fogFull = readFog(r, t, raw)
  const files: { name: string; data: Buffer }[] = []
  if (fogFull && tint) {
    const { data, ...fog } = fogFull
    files.push({ name: fog.png, data: encodePngRgba(fog.w, fog.h, data) })
    effects[WEATHER.fogHorizontal] = { ...(effects[WEATHER.fogHorizontal] ?? { gammaTarget: 0, stepDelay: 0 }), fog: { ...fog, tint: tint.color, tintCoef: tint.coef } }
  }
  // tempête de sable (Route 111) : feuille, palette et nombre de sprites lus en exécutant sa fonction main
  const sand = readSandstorm(r, t.funcs[WEATHER.sandstorm][1], codeRange(t))
  if (sand) {
    const { data, ...meta } = sand
    files.push({ name: meta.png, data: encodePngRgba(64, 96, data) })
    effects[WEATHER.sandstorm] = { ...(effects[WEATHER.sandstorm] ?? { gammaTarget: 0, stepDelay: 0 }), sand: meta }
  }
  // cendres (Route 113) : feuille et nombre de sprites lus en exécutant sa fonction main, palette des sprites météo
  const ash = readAsh(r, t.funcs[WEATHER.volcanicAsh][1], codeRange(t), raw)
  if (ash) {
    const { data, ...meta } = ash
    files.push({ name: meta.png, data: encodePngRgba(64, 64 * meta.frames.length, data) })
    effects[WEATHER.volcanicAsh] = { ...(effects[WEATHER.volcanicAsh] ?? { gammaTarget: 0, stepDelay: 0 }), ash: meta }
  }
  // pluie (3), orage (5), averse (13) : gouttes de la ROM, vitesses, nombre de gouttes ; éclairs de l'orage et de l'averse
  const rain = readRain(r, t.funcs[WEATHER.rain][1], raw)
  const rainFx = rain ? rainEffects(writes, WEATHER.rain, WEATHER.thunderstorm, WEATHER.downpour) : null
  const thunder = rainFx ? readThunder(r, t.funcs[WEATHER.thunderstorm][1]) : null
  if (rain && rainFx && thunder) {
    files.push({ name: rain.sheet.png, data: encodePngRgba(rain.png.w, rain.png.h, rain.png.data) })
    for (const [k, v] of Object.entries(rainFx)) effects[Number(k)] = { ...(effects[Number(k)] ?? { gammaTarget: 0, stepDelay: 0 }), rain: v }
  }
  // nuages (1), bulles (14), sécheresse (12) : lus dans la ROM, chacun indépendant (un illisible = sans effet, jamais d'échec global)
  const extra = (n: number, e: Partial<WeatherEffect>): void => void (effects[n] = { ...(effects[n] ?? { gammaTarget: 0, stepDelay: 0 }), ...e })
  try {
    const clouds = readClouds(r, t.funcs[WEATHER.sunnyClouds][1], codeRange(t))
    if (clouds) {
      const { data, ...meta } = clouds
      files.push({ name: meta.png, data: encodePngRgba(64, 64, data) })
      extra(WEATHER.sunnyClouds, { clouds: meta })
    }
    const bubbles = readBubbles(r, t.funcs[WEATHER.bubbles], codeRange(t), raw)
    if (bubbles) {
      const { data, ...meta } = bubbles
      files.push({ name: meta.png, data: encodePngRgba(8, 8 * meta.frames.length, data) })
      extra(WEATHER.bubbles, { bubbles: meta })
    }
    const drought = readDrought(r)
    if (drought) extra(WEATHER.drought, { drought })
  } catch {
    // effets de Hoenn illisibles : terrain sans eux
  }
  return { data: { palTypes: Array.from(r.rom.subarray(t.palTypes, t.palTypes + 32)), gamma: g.gamma, altGamma: g.alt, effects, coordWeather: coordWeather(r, t), cycles: weatherCycles(r), ...(rain && rainFx && thunder ? { rain: rain.sheet, thunder } : {}) }, files }
}

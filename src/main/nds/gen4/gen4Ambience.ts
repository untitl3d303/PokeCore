// Météo du jour et ambiances de terrain de Platine, lues dans le code de la ROM (tables trouvées par structure).
import type { DsAmbience, DsFieldCamera } from '../../../shared/dsAmbience'
import { fogAlpha, screenExtent, viewDepth, zBuffer } from '../../../shared/dsAmbience'
import { Cpu, EWRAM, Memory, ROM_BASE } from '../../../shared/thumb'
import { WEATHER } from '../../../shared/weather'
import { readArm9 } from '../ndsIcons'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { ARCHIVES, type ZoneHeader } from './gen4Maps'
import { canvas, chars, drawScreen, palette, pngUrl, readScreen } from './gen4UiGfx'

const DAYS = 366
const PLACES = 5
export const YEARLY_START = 32 // numéros 32 à 36 : la météo du jour
const EFFECTS = 31
const EFFECT_SIZE = 28
const CAMERAS = 17
const CAMERA_SIZE = 24

/** Table des 366 jours × 5 lieux : la seule suite de petits nombres sans ligne uniforme ; bien calée, elle a le moins
 * de couples (lieu, météo) différents. */
export function findDailyTables(code: Buffer): number[] {
  const hits: number[] = []
  let best = Infinity
  let start = 0
  for (let i = 0; i <= code.length; i++) {
    if (i < code.length && code[i] < YEARLY_START) continue
    for (let at = start; at + DAYS * PLACES <= i; at++) {
      const pairs = new Set<number>()
      let d = 0
      for (; d < DAYS; d++) {
        const o = at + d * PLACES
        if (code[o] === code[o + 1] && code[o] === code[o + 2] && code[o] === code[o + 3] && code[o] === code[o + 4]) break
        for (let p = 0; p < PLACES; p++) pairs.add(p * YEARLY_START + code[o + p])
      }
      if (d < DAYS || pairs.size > best) continue
      if (pairs.size < best) hits.length = 0
      best = pairs.size
      hits.push(at)
    }
    start = i + 1
  }
  return hits
}

const daily = new WeakMap<NdsRom, Buffer>()
function dailyTable(rom: NdsRom): Buffer {
  let t = daily.get(rom)
  if (!t) {
    const code = readArm9(rom)
    const hits = findDailyTables(code)
    if (hits.length !== 1) throw new Error(`météo du jour : ${hits.length} tables au lieu d'une`)
    daily.set(rom, (t = code.subarray(hits[0], hits[0] + DAYS * PLACES)))
  }
  return t
}

/** Jour dans la table (année de 366 jours : le 29 février est sauté les autres années). */
export function yearDay(date: Date): number {
  const y = date.getFullYear()
  const day = Math.round((Date.UTC(y, date.getMonth(), date.getDate()) - Date.UTC(y, 0, 1)) / 86400000)
  const leap = new Date(y, 1, 29).getMonth() === 1
  return date.getMonth() > 1 && !leap ? day + 1 : day
}

/** Numéro de météo de la zone un jour donné (date du PC). */
export function dailyWeather(rom: NdsRom, weather: number, date: Date): number {
  if (weather < YEARLY_START || weather >= YEARLY_START + PLACES) return weather
  return dailyTable(rom)[yearDay(date) * PLACES + weather - YEARLY_START]
}

interface Effect {
  bg: number // image de fond de l'effet (0xFFFF = aucune)
  run: number // adresse de sa fonction, dans le module
}

interface Code {
  overlay: Buffer
  base: number
  effects: Effect[]
  cameras: DsFieldCamera[]
  images: number[][] // [palette, tuiles, carte] de weather_sys
}

function findEffects(o: Buffer, base: number): Effect[] | null {
  const ok = (p: number): boolean => {
    const run = o.readUInt32LE(p + 24)
    const size = o.readUInt32LE(p + 4)
    return run > base && run < base + o.length && size > 0 && size < 0x2000 && [8, 12, 16, 20].every((k) => o.readUInt32LE(p + k) === 0)
  }
  for (let at = 0; at + EFFECTS * EFFECT_SIZE <= o.length; at += 4) {
    let n = 0
    while (n < EFFECTS && ok(at + n * EFFECT_SIZE)) n++
    if (n === EFFECTS) return Array.from({ length: n }, (_, i) => ({ bg: o.readUInt16LE(at + i * EFFECT_SIZE + 2), run: o.readUInt32LE(at + i * EFFECT_SIZE + 24) - base }))
  }
  return null
}

function findCameras(o: Buffer): DsFieldCamera[] | null {
  const ok = (p: number): boolean => {
    const [d, near, far] = [o.readUInt32LE(p), o.readUInt32LE(p + 16), o.readUInt32LE(p + 20)]
    const fov = o.readUInt16LE(p + 14)
    return d > 0x50000 && d < 0x1000000 && o.readUInt16LE(p + 4) > 0xc000 && o.readUInt32LE(p + 6) === 0 && o[p + 12] <= 1 && fov > 200 && fov < 8000 && near > 0 && far > near && far < 0x2000000 && ((near | far) & 0xfff) === 0
  }
  const turn = (2 * Math.PI) / 65536
  for (let at = 0; at + CAMERAS * CAMERA_SIZE <= o.length; at += 4) {
    let n = 0
    while (n < CAMERAS && ok(at + n * CAMERA_SIZE)) n++
    if (n < CAMERAS) continue
    return Array.from({ length: n }, (_, i) => {
      const p = at + i * CAMERA_SIZE
      return { distance: o.readUInt32LE(p) / 4096, pitch: (65536 - o.readUInt16LE(p + 4)) * turn, ortho: o[p + 12] === 1, fov: o.readUInt16LE(p + 14) * turn, near: o.readUInt32LE(p + 16) / 4096, far: o.readUInt32LE(p + 20) / 4096 }
    })
  }
  return null
}

const weatherFiles = (rom: NdsRom): Buffer[] => {
  const path = [...rom.files.keys()].find((k) => k.endsWith('weather_sys.narc'))
  if (!path) throw new Error('archive météo absente')
  return rom.narc(path).map((b) => unpacked(b))
}

// Onze triplets de numéros dont les fichiers sont bien palette, tuiles, carte.
function findImages(o: Buffer, a: Buffer[]): number[][] | null {
  const magic = ['RLCN', 'RGCN', 'RCSN']
  for (let at = 0; at + 11 * 12 <= o.length; at += 4) {
    let n = 0
    while (n < 11 * 3 && a[o.readUInt32LE(at + n * 4)]?.toString('latin1', 0, 4) === magic[n % 3]) n++
    if (n === 33) return Array.from({ length: 11 }, (_, i) => [0, 4, 8].map((k) => o.readUInt32LE(at + i * 12 + k)))
  }
  return null
}

const codes = new WeakMap<NdsRom, Code>()
function weatherCode(rom: NdsRom): Code {
  let c = codes.get(rom)
  if (c) return c
  const a = weatherFiles(rom)
  for (let id = 0; id < overlayCount(rom) && !c; id++) {
    const overlay = readOverlay(rom, id)
    const base = overlayAddress(rom, id)
    const effects = findEffects(overlay, base)
    if (!effects) continue
    const cameras = findCameras(overlay)
    const images = findImages(overlay, a)
    if (cameras && images) c = { overlay, base, effects, cameras, images }
  }
  if (!c) throw new Error('effets météo introuvables')
  codes.set(rom, c)
  return c
}

/** Appels faits par la première étape d'un effet : 4 registres puis 2 mots de pile. */
function effectCalls(c: Code, weather: number): number[][] {
  const cpu = new Cpu(new Memory(c.overlay))
  const start = ROM_BASE + (c.effects[weather].run & ~1)
  const calls: number[][] = []
  cpu.hook = (addr, u) => {
    if (addr === start) return false
    calls.push([u.r[0], u.r[1], u.r[2], u.r[3], u.mem.r32(u.r[13]), u.mem.r32(u.r[13] + 4)])
    u.r[0] = 0
    return true
  }
  cpu.call(start, [0, EWRAM + 0x1000], 2000)
  return calls
}

export interface EffectParams {
  fog?: { slope: number; offset: number; color: number }
  eva?: number // force du voile d'image, sur 16
}

/** Brouillard et transparence d'un effet, tels que son code les demande. */
export function effectParams(rom: NdsRom, weather: number): EffectParams {
  const c = weatherCode(rom)
  const out: EffectParams = {}
  if (!c.effects[weather]) return out
  const isFog = (slope: number, offset: number, color: number): boolean => slope >= 1 && slope <= 10 && offset >= 0x4000 && offset <= 0x7fff && color <= 0x7fff
  for (const [, r1, r2, r3, s0, s1] of effectCalls(c, weather)) {
    // deux formes : (tâche, réglage, pente, décalage, couleur) ou (.., .., .., pente, décalage, couleur)
    if (!out.fog && isFog(r2, r3, s0)) out.fog = { slope: r2, offset: r3, color: s0 }
    else if (!out.fog && isFog(r3, s0, s1)) out.fog = { slope: r3, offset: s0, color: s1 }
    if (out.eva === undefined && r1 === 0 && r2 > 0 && r2 <= 16 && r3 > 0 && r3 <= 60) out.eva = r2
  }
  return out
}

const BEHIND = [8, 13] // le jeu met ces voiles derrière la 3D (priorité 3)
const AMBIENT = [1, 8, 13, 14, 15, 23, 26, 27, 28, 29, 30]
const FOREST = 23
const SCRIPT_EFFECT = 26
const BEHIND_H = 1024

const rgb = (c: number): [number, number, number] => [(c & 31) / 31, ((c >> 5) & 31) / 31, ((c >> 10) & 31) / 31]

// rien si l'écran de la DS n'en montre nulle part
function fogOf(cam: DsFieldCamera, f: NonNullable<EffectParams['fog']>): DsAmbience['fog'] {
  const far = fogAlpha(zBuffer(cam, viewDepth(cam, screenExtent(cam).top)), f.offset, f.slope)
  return far > 0 ? { cam, offset: f.offset, slope: f.slope, color: rgb(f.color) } : undefined
}

function veilImage(rom: NdsRom, [pal, chr, scr]: number[], behind: boolean): { png: string; w: number; h: number } {
  const a = weatherFiles(rom)
  const img = drawScreen(canvas(256, 256), readScreen(a[scr]), { chars: chars(a[chr]), pal: palette(a[pal]) }, 0, 0, 32, 32)
  if (!behind) return { png: pngUrl(img), w: 256, h: 256 }
  // fond derrière le décor : la dernière ligne de l'écran est répétée pour les vues plus hautes que celui de la DS
  const tall = canvas(256, BEHIND_H)
  for (let y = 0; y < BEHIND_H; y++) tall.rgba.set(img.rgba.subarray(Math.min(y, 191) * 1024, Math.min(y, 191) * 1024 + 1024), y * 1024)
  return { png: pngUrl(tall), w: 256, h: BEHIND_H }
}

/** Le script d'arrivée de la zone ne fait-il que demander l'effet 26 (commande 0x2CD puis fin) ? */
export function scriptForcesEffect(rom: NdsRom, header: ZoneHeader): boolean {
  const b = rom.narc(ARCHIVES.scripts)[header.scripts]
  if (!b) return false
  for (let o = 0; o + 4 <= b.length && b.readUInt16LE(o) !== 0xfd13; o += 4) {
    const at = o + 4 + b.readUInt32LE(o)
    if (at + 4 <= b.length && b.readUInt32LE(at) === 0x000202cd) return true
  }
  return false
}

const cache = new WeakMap<NdsRom, Map<string, DsAmbience | undefined>>()

/** Ambiance d'une zone pour son numéro de météo (déjà celui du jour) ; undefined = rien à ajouter. */
/** Caméra de la zone, lue dans la table du jeu ; undefined si elle n'est pas trouvée. */
export function zoneCamera(rom: NdsRom, header: ZoneHeader): DsFieldCamera | undefined {
  try {
    return weatherCode(rom).cameras[header.camera]
  } catch {
    return undefined
  }
}

export function zoneAmbience(rom: NdsRom, header: ZoneHeader, weather: number): DsAmbience | undefined {
  try {
    return readAmbience(rom, header, weather)
  } catch (e) {
    console.error('Sinnoh, ambiance illisible :', e) // la carte s'ouvre quand même
    return undefined
  }
}

function readAmbience(rom: NdsRom, header: ZoneHeader, weather: number): DsAmbience | undefined {
  const w = weather === 0 && scriptForcesEffect(rom, header) ? SCRIPT_EFFECT : weather
  if (!AMBIENT.includes(w)) return undefined
  let known = cache.get(rom)
  if (!known) cache.set(rom, (known = new Map()))
  const key = `${w}:${header.camera}`
  if (known.has(key)) return known.get(key)
  const c = weatherCode(rom)
  const cam = c.cameras[header.camera] ?? c.cameras[0]
  const p = effectParams(rom, w)
  const out: DsAmbience = {}
  if (w === 14 || w === 15) out.when = WEATHER.fogHorizontal
  if (p.fog) out.fog = fogOf(cam, p.fog)
  const set = c.images[c.effects[w].bg]
  if (set && p.eva) {
    const behind = BEHIND.includes(w)
    out.veil = { ...veilImage(rom, set, behind), alpha: p.eva / 16, ...(behind ? { behind } : {}), ...(w === FOREST ? { drift: true } : {}) }
  }
  const result = out.fog || out.veil ? out : undefined
  known.set(key, result)
  return result
}

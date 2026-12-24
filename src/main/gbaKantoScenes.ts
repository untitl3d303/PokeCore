// Ascenseurs et départ du Paquebot (Rouge Feu / Vert Feuille) : tout est retrouvé depuis le code des specials (table
// gSpecials), les tableaux par leurs constantes, les étages en exécutant les deux fonctions du jeu pour chaque carte.
import { ANIMATE_ELEVATOR, ELEVATOR_CURSOR, FLOOR_WINDOW, GET_ELEVATOR_FLOOR, SS_ANNE_LEAVES, type AnneData, type ElevatorData } from '@shared/kantoScenes'
import { blTargets, romLiterals, thumbCalls } from '@shared/romScan'
import { Cpu, Memory } from '@shared/thumb'
import { FAN_TRAINER_NAME } from '@shared/kantoFanClub'
import type { Reader } from './gbaMaps'
import { spritePalette } from './gbaSprites'
import { decode } from './gbaText'
import { encodePngRgba } from './pngRgba'
import { specialFunc } from './romSpecialScan'

const BASE = 0x08000000
const inRom = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length
// constantes d'une fonction qui désignent des données : dans la ROM et loin d'elle (les tâches qu'elle lance sont voisines)
const data = (r: Reader, f: number, max: number): number[] => romLiterals(r.rom, f + BASE, max).filter((v) => inRom(r, v) && Math.abs(v - BASE - f) > 0x2000).map((v) => v - BASE)

// gSaveBlock1Ptr = premier pointeur en IWRAM du pool ; dynamicWarp = octets 20 (groupe) et 21 (carte).
function floorsByMap(r: Reader, getFloor: number, cursor: number): Pick<ElevatorData, 'floorVar' | 'floor' | 'floors' | 'cursors'> | null {
  const save = romLiterals(r.rom, getFloor + BASE, 20).find((v) => v >>> 24 === 3)
  if (save === undefined) return null
  // défilement et ligne du menu (les deux mots en EWRAM de la fonction) : leur somme = l'entrée de l'étage actuel
  const rows = [...new Set(romLiterals(r.rom, cursor + BASE, 160).filter((v) => v >>> 24 === 2))]
  const mem = new Memory(r.rom)
  const cpu = new Cpu(mem)
  const block = 0x02010000
  let floorVar = 0
  let floor = 0
  cpu.hook = (addr, c) => {
    if (addr === getFloor + BASE || addr === cursor + BASE) return false
    floorVar = c.r[0] // seul appel : VarSet(VAR de l'étage, étage)
    floor = c.r[1]
    return true
  }
  const run = (g: number, n: number): [number, number] => {
    mem.w32(save, block)
    mem.w8(block + 20, g)
    mem.w8(block + 21, n)
    floorVar = 0
    cpu.call(getFloor + BASE + 1, [], 2000)
    const value = floor
    const row = cpu.call(cursor + BASE + 1, [], 2000)
    return [value, rows.length === 2 ? mem.r16(rows[0]) + mem.r16(rows[1]) : row]
  }
  const [fallback] = run(127, 127)
  if (floorVar < 0x4000) return null
  const out = { floorVar, floor: fallback, floors: {} as Record<string, number>, cursors: {} as Record<string, number> }
  for (let g = 0; g < 43; g++)
    for (let n = 0; n < 128; n++) {
      const [f, c] = run(g, n)
      if (f !== fallback) out.floors[`${g}.${n}`] = f
      if (c !== 0) out.cursors[`${g}.${n}`] = c
    }
  return out
}

const table3 = (r: Reader, o: number): number[][] => [0, 1, 2].map((i) => [0, 1, 2].map((j) => r.u16(o + i * 6 + j * 2)))
const bytes9 = (r: Reader, o: number): number[] => Array.from({ length: 9 }, (_, i) => r.rom[o + i])

export function extractElevator(r: Reader): ElevatorData | null {
  const [getFloor, cursor, move, draw] = [GET_ELEVATOR_FLOOR, ELEVATOR_CURSOR, ANIMATE_ELEVATOR, FLOOR_WINDOW].map((id) => specialFunc(r, id))
  if (getFloor === null || cursor === null || move === null || draw === null) return null
  // fenêtre : gabarit, texte « vous êtes à », tableau des noms d'étages (suite de pointeurs)
  const lits = data(r, draw, 70)
  const at = lits.findIndex((o) => [0, 1, 2, 3].every((k) => r.isPtr(r.u32(o + k * 4))))
  if (at < 2) return null
  const names: string[] = []
  for (let i = 0; i < 16 && r.isPtr(r.u32(lits[at] + i * 4)); i++) names.push(decode(r, r.off(r.u32(lits[at] + i * 4)), true) ?? '')
  const t = lits[at - 2]
  // trajet : durées de la secousse, puis la fonction de la fenêtre (3e appel) et sa tâche (1er code du pool)
  const view = blTargets(r.rom, move + BASE, 70)[2]
  if (view === undefined) return null
  const task = romLiterals(r.rom, view, 30).find((v) => inRom(r, v) && v & 1)
  const shakes = data(r, move, 55)[0]
  const steps = data(r, view - BASE, 30)[0]
  if (task === undefined || shakes === undefined || steps === undefined) return null
  const up = data(r, (task & ~1) - BASE, 60)[0]
  const down = up === undefined ? undefined : up + 18 // les deux tableaux 3 x 3 (16 bits) se suivent
  const maps = floorsByMap(r, getFloor, cursor)
  if (up === undefined || down === undefined || !maps) return null
  // sons : dernier appel du trajet (PlaySE), repris à la fin de la tâche de secousse
  const calls = thumbCalls(r.rom, move + BASE, 60).calls
  const play = calls[calls.length - 1]
  const shakeTask = romLiterals(r.rom, move + BASE, 10).find((v) => inRom(r, v) && v & 1)
  const end = shakeTask === undefined ? undefined : thumbCalls(r.rom, shakeTask & ~1, 60).calls.find((c) => c.target === play?.target)
  return {
    ...maps,
    title: decode(r, lits[at - 1]) ?? '',
    names,
    window: { x: r.rom[t + 1], y: r.rom[t + 2], w: r.rom[t + 3], h: r.rom[t + 4] },
    shakes: bytes9(r, shakes),
    steps: bytes9(r, steps),
    up: table3(r, up),
    down: table3(r, down),
    se: play?.args[0] ?? 0,
    seEnd: end?.args[0] ?? 0
  }
}

// Deux planches non compressées, décrites par deux entrées voisines {pointeur, taille, étiquette 4000 / 4001}.
function anneSheets(r: Reader): [number, number] | null {
  for (let p = 0; p + 16 <= r.rom.length; p += 4) {
    if (r.u16(p + 6) !== 4000 || r.u16(p + 14) !== 4001) continue
    if (r.isPtr(r.u32(p)) && r.isPtr(r.u32(p + 8))) return [r.off(r.u32(p)), r.off(r.u32(p + 8))]
  }
  return null
}

// Images de `w` x `h` cases (4 bits, à la suite), rangées côte à côte.
function frames(r: Reader, from: number, n: number, w: number, h: number, pal: number[]): string {
  const W = n * w * 8
  const rgba = Buffer.alloc(W * h * 8 * 4)
  for (let t = 0; t < n * w * h; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const byte = r.rom[from + t * 32 + y * 4 + (x >> 1)]
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (!ci) continue
        const k = t % (w * h)
        const o = ((Math.floor(k / w) * 8 + y) * W + Math.floor(t / (w * h)) * w * 8 + (k % w) * 8 + x) * 4
        rgba[o] = (pal[ci] >> 16) & 255
        rgba[o + 1] = (pal[ci] >> 8) & 255
        rgba[o + 2] = pal[ci] & 255
        rgba[o + 3] = 255
      }
  return encodePngRgba(W, h * 8, rgba).toString('base64')
}

// `boat` = image (objet d'événement) du bateau sur la carte : les deux effets prennent sa palette.
export function extractAnne(r: Reader, boat: number): AnneData | null {
  const sheets = anneSheets(r)
  const f = specialFunc(r, SS_ANNE_LEAVES)
  const pal = spritePalette(r, boat)
  if (!sheets || f === null || !pal) return null
  const horn = thumbCalls(r.rom, f + BASE, 10).calls[0]?.args[0] ?? 0
  return { wake: frames(r, sheets[0], 2, 2, 4, pal), smoke: frames(r, sheets[1], 4, 2, 2, pal), horn }
}

// Les deux noms de champions que le special 165 recopie quand personne n'a encore combattu en lien : les deux textes
// du pool de la fonction qu'il appelle en dernier.
export function extractFanNames(r: Reader): string[] {
  const f = specialFunc(r, FAN_TRAINER_NAME)
  if (f === null) return []
  const last = blTargets(r.rom, f + BASE, 70)[0]
  if (last === undefined) return []
  return data(r, last - BASE, 60).slice(0, 2).map((o) => decode(r, o) ?? '')
}

// Image de l'objet d'événement local `id` de la carte dont l'en-tête est à `header`.
export function objectGraphics(r: Reader, header: number, id: number): number | null {
  if (!r.isPtr(r.u32(header + 4))) return null
  const events = r.off(r.u32(header + 4))
  if (!r.isPtr(r.u32(events + 4))) return null
  const list = r.off(r.u32(events + 4))
  for (let i = 0; i < r.rom[events]; i++) if (r.rom[list + i * 24] === id) return r.rom[list + i * 24 + 1]
  return null
}

// Nouvelle partie de 5e génération : lieu, argent, sac, drapeaux, les trois créatures de départ, points de retour.
// Tout est lu dans les scripts et les modules de la ROM, retrouvé par sa forme.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readText } from '../ndsText'
import { readGen5Items } from './gen5Items'
import { readGen5Zones, type Gen5Zone } from './gen5Zones'

const SCRIPTS = 'a/0/5/6'
const TEXTS = 'a/0/0/2'
const ENTRIES_END = 0xfd13
// Commandes de script utiles ici ; toutes les autres arrêtent la lecture.
const OP = { halt: 2, call: 4, ret: 5, flag: 35, set: 40, change: 196, teleport: 217, money: 249, give: 268 } as const

/** Points d'entrée d'un fichier de scripts : des distances, comptées après chaque mot. */
export function scriptEntries(b: Buffer): number[] {
  const out: number[] = []
  for (let o = 0; o + 4 <= b.length && b.readUInt16LE(o) !== ENTRIES_END; o += 4) out.push(o + 4 + b.readInt32LE(o))
  return out
}

export interface Gen5Setup {
  flags: number[]
  vars: [id: number, value: number][]
  money: number
  respawn: number // rang du point de retour, à partir de 1
}

/** Lit le script de mise en place d'une partie ; null dès que la suite principale contient autre chose. */
export function readSetup(b: Buffer, at: number): Gen5Setup | null {
  const out: Gen5Setup = { flags: [], vars: [], money: 0, respawn: 0 }
  // Un sous-script inconnu (statistiques de jeu, selon la version et le sexe) ne change rien ici : il est ignoré en entier.
  const run = (start: number, sub: boolean, into: Gen5Setup): boolean => {
    let o = start
    const u = (): number => ((o += 2), b.readUInt16LE(o - 2))
    while (o >= 0 && o + 2 <= b.length) {
      const op = u()
      if (op === (sub ? OP.ret : OP.halt)) return true
      if (o + 4 > b.length) return false
      if (op === OP.flag) into.flags.push(u())
      else if (op === OP.set) into.vars.push([u(), u()])
      else if (op === OP.teleport) into.respawn = u()
      else if (op === OP.money) into.money += u()
      else if (op === OP.call && !sub) {
        const target = o + 4 + b.readInt32LE(o)
        o += 4
        const part: Gen5Setup = { flags: [], vars: [], money: 0, respawn: 0 }
        if (!run(target, true, part)) continue
        into.flags.push(...part.flags)
        into.vars.push(...part.vars)
      } else return false
    }
    return false
  }
  return run(at, false, out) ? out : null
}

export interface Gen5Respawn {
  flag: number // drapeau « lieu déjà visité »
  returnHere: boolean // on y revient après une défaite
  onVisit: boolean // le drapeau se pose en arrivant
  zone: number
  x: number
  y: number
  town: number // zone du dehors
}

const ROW = 20
const MIN_ROWS = 60

/** Tables de points de retour : fiches de 20 octets (drapeau, réglages, puis trois lieux). */
export function findRespawns(b: Buffer, zones: number): Gen5Respawn[][] {
  const row = (o: number): boolean =>
    b.readUInt16LE(o) > 0 && b.readUInt16LE(o) < 0x1000 && b.readUInt16LE(o + 2) < 4 &&
    b.readUInt16LE(o + 4) > 0 && [4, 8].every((k) => b.readUInt16LE(o + k) < zones) &&
    [4, 8].some((k) => b.readUInt16LE(o + k) === b.readUInt16LE(o + 14)) // la Ville Noire est la zone 0
  const out: Gen5Respawn[][] = []
  for (let start = 0; start + ROW <= b.length; start += 2) {
    let n = 0
    while (start + (n + 1) * ROW <= b.length && row(start + n * ROW)) n++
    // Assez de fiches, et assez de lieux différents (une zone d'octets répétés passerait sinon le contrôle).
    if (n < MIN_ROWS || new Set(Array.from({ length: n }, (_, i) => b.readUInt16LE(start + i * ROW + 4))).size < MIN_ROWS) continue
    out.push(Array.from({ length: n }, (_, i) => {
      const o = start + i * ROW
      const bits = b.readUInt16LE(o + 2)
      return { flag: b.readUInt16LE(o), returnHere: (bits & 1) === 1, onVisit: (bits & 2) === 2, zone: b.readUInt16LE(o + 4), x: b[o + 6], y: b[o + 7], town: b.readUInt16LE(o + 8) }
    }))
    start += n * ROW - 2
  }
  return out
}

export interface Gen5Start extends Gen5Setup {
  town: number // zone où commence l'histoire (scène d'ouverture, devant la maison)
  townSpot: { x: number; y: number }
  zone: number // la maison : première case où l'on joue
  x: number
  y: number
  bag: { boy: number[]; girl: number[] } // numéros d'objets de la ROM, un de chaque
  starters: number[] // numéros nationaux, dans l'ordre du choix
  starterLevel: number
  starterVar: number // variable qui retient le choix : 0, 1 ou 2
  rivalName: string // proposé pour le rival
}

/** La seule candidate ; sinon une erreur qui dit combien il y en a. */
function only<T>(found: T[], what: string): T {
  if (found.length !== 1) throw new Error(`${what} : ${found.length} candidats au lieu d'un`)
  return found[0]
}

// Fichier de scripts dont la première entrée installe la partie : une somme d'argent, un point de retour, beaucoup de drapeaux.
function setupOf(files: Buffer[]): Gen5Setup {
  return only(files.flatMap((b) => {
    const at = scriptEntries(b)[0]
    const s = at !== undefined && at < b.length ? readSetup(b, at) : null
    return s && s.money > 0 && s.respawn > 0 && s.flags.length > 100 ? [s] : []
  }), 'script de nouvelle partie')
}

const OPENING = 30 // entrée du script de la ville jouée à l'ouverture

// Les commandes ne sont pas toujours à une adresse paire : on cherche octet par octet.
// La scène d'ouverture finit par un changement de zone vers la maison, une autre zone du même lieu.
function homeOf(b: Buffer, town: Gen5Zone, zones: Gen5Zone[]): { zone: number; x: number; y: number } {
  const entries = scriptEntries(b)
  for (let o = entries[OPENING - 1]; o + 12 <= b.length; o++) {
    if (b.readUInt16LE(o) !== OP.change) continue
    const [id, x, height, y, dir] = [2, 4, 6, 8, 10].map((k) => b.readUInt16LE(o + k))
    const room = zones[id]
    if (room && id !== town.id && room.place === town.place && x < 64 && y < 64 && height < 16 && dir < 4) return { zone: id, x, y }
  }
  throw new Error('maison du départ introuvable')
}

// Trois espèces de trois en trois, premières de leur lignée, après celles de la 4e génération.
function startersOf(overlays: Buffer[]): number[] {
  const FIRST = 494
  const found = overlays.flatMap((b) => {
    const out: number[][] = []
    for (let o = 0; o + 6 <= b.length; o += 2) {
      const a = b.readUInt16LE(o)
      if (a > FIRST && a < FIRST + 8 && b.readUInt16LE(o + 2) === a + 3 && b.readUInt16LE(o + 4) === a + 6) out.push([a, a + 3, a + 6])
    }
    return out
  })
  return only(found, 'créatures de départ')
}

// Dans le script de la ville : variable <- rang, (statistique), espèce choisie <- numéro ; puis le don, avec son niveau.
function choiceOf(b: Buffer, starters: number[]): { starterVar: number; starterLevel: number } {
  const u = (o: number): number => b.readUInt16LE(o)
  const picks: { id: number; species: number }[][] = starters.map(() => [])
  for (let o = 0; o + 18 <= b.length; o++) {
    if (u(o) !== OP.set || u(o + 12) !== OP.set) continue
    const rank = starters.indexOf(u(o + 16))
    if (rank >= 0 && u(o + 4) === rank) picks[rank].push({ id: u(o + 2), species: u(o + 14) })
  }
  const first = only(picks[0], 'choix du départ')
  if (!picks.every((p) => p.length === 1 && p[0].id === first.id && p[0].species === first.species)) throw new Error('choix du départ : variables différentes')
  const levels: number[] = []
  for (let o = 0; o + 10 <= b.length; o++)
    if (u(o) === OP.give && u(o + 4) === first.species && u(o + 6) === 0 && u(o + 8) > 0 && u(o + 8) <= 100) levels.push(u(o + 8))
  return { starterVar: first.id, starterLevel: only(levels, 'niveau du départ') }
}

// Petit module chargé une fois : l'objet du garçon, celui de la fille (même nom), puis l'objet commun.
function bagOf(rom: NdsRom, overlays: Buffer[]): Gen5Start['bag'] {
  const { items, names } = readGen5Items(rom)
  const found = overlays.filter((b) => b.length < 1000).flatMap((b) => {
    const out: Gen5Start['bag'][] = []
    for (let o = 0; o + 12 <= b.length; o += 4) {
      const [boy, girl, both] = [0, 4, 8].map((k) => b.readUInt32LE(o + k))
      if (boy !== girl && names[boy] === names[girl] && [boy, girl, both].every((i) => items[i]?.important && items[i].pocket === 4)) out.push({ boy: [boy, both], girl: [girl, both] })
    }
    return out
  })
  return only(found, 'sac de départ')
}

export const INTRO = { text: 54, lines: 40, rival: 25 }

const respawnCache = new WeakMap<NdsRom, Gen5Respawn[]>()

/** Points de retour ; le rang donné par les scripts commence à 1. */
export function readGen5Respawns(rom: NdsRom): Gen5Respawn[] {
  let got = respawnCache.get(rom)
  if (got) return got
  const zones = readGen5Zones(rom).length
  const found = Array.from({ length: overlayCount(rom) }, (_, i) => findRespawns(readOverlay(rom, i), zones)).flat()
  respawnCache.set(rom, (got = only(found, 'points de retour')))
  return got
}

const cache = new WeakMap<NdsRom, Gen5Start>()

export function readGen5Start(rom: NdsRom): Gen5Start {
  let got = cache.get(rom)
  if (got) return got
  const zones = readGen5Zones(rom)
  const scripts = rom.narc(SCRIPTS)
  const overlays = Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i))
  const setup = setupOf(scripts)
  const town = zones[readGen5Respawns(rom)[setup.respawn - 1].town]
  const intro = readText(rom.narc(TEXTS)[INTRO.text])
  const rivalName = intro[INTRO.rival] ?? ''
  if (intro.length !== INTRO.lines || !/^\p{Lu}[\p{L}-]{1,9}$/u.test(rivalName)) throw new Error('discours du début non reconnu')
  const starters = startersOf(overlays)
  got = {
    ...setup,
    town: town.id,
    townSpot: { x: town.fly.x, y: town.fly.z },
    ...homeOf(scripts[town.scripts], town, zones),
    bag: bagOf(rom, overlays),
    starters,
    ...choiceOf(scripts[town.scripts], starters),
    rivalName
  }
  cache.set(rom, got)
  return got
}

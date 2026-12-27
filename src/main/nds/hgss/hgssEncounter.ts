// HeartGold : quelle entrée en combat jouer, avec ses images et ses tables, le tout lu dans la ROM du joueur.
import type { EncounterSpec, HgTables } from '../../../shared/gen4Encounter'
import type { HgPlaceTables } from '../../../shared/gen4Encounter/hg'
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { archive, canvas, cellImage, chars, drawScreen, palette, readScreen } from '../gen4/gen4UiGfx'
import type { EncounterArt, Placed } from '../gen4/gen4Encounter'
import { specialArt, specialTables } from './hgssEncounterSpecial'
import { vsArt, vsTables } from './hgssEncounterVs'

// ----- Le choix -----

export interface HgChoiceTables {
  /** Classe de dresseur -> rang dans la liste des effets. */
  classes: Map<number, number>
  species: Map<number, number>
  /** Numéro d'effet par rang ; null : effet du lieu. */
  effects: (number | null)[]
}

const EFFECTS = 45
const CLASSES = 32
const SPECIES = 11

/** 32 mots « classe + rang × 1024 » dont les 21 premiers rangs se suivent ; les espèces avant, les effets après. */
function findChoice(b: Buffer): HgChoiceTables | null {
  const word = (at: number): [number, number] => [b.readUInt16LE(at) & 1023, b.readUInt16LE(at) >> 10]
  for (let at = SPECIES * 2; at + CLASSES * 2 + EFFECTS * 4 <= b.length; at += 2) {
    let i = 0
    while (i < 21 && word(at + i * 2)[1] === i) i++
    if (i < 21) continue
    const classes = Array.from({ length: CLASSES }, (_, k) => word(at + k * 2))
    const species = Array.from({ length: SPECIES }, (_, k) => word(at - SPECIES * 2 + k * 2))
    const effects = Array.from({ length: EFFECTS }, (_, k) => b.readUInt16LE(at + CLASSES * 2 + k * 4))
    if (classes.some(([, rank]) => rank >= EFFECTS) || species.some(([n, rank]) => !n || rank < 22 || rank >= EFFECTS)) continue
    if (effects.some((e) => e !== 0xffff && e > 46)) continue
    return { classes: new Map(classes), species: new Map(species), effects: effects.map((e) => (e === 0xffff ? null : e)) }
  }
  return null
}

const choiceOf = new WeakMap<NdsRom, HgChoiceTables>()

export function hgChoiceTables(rom: NdsRom): HgChoiceTables {
  let found = choiceOf.get(rom) ?? null
  if (!found) {
    found = findChoice(readArm9(rom))
    if (!found) throw new Error('table des entrées en combat absente')
    choiceOf.set(rom, found)
  }
  return found
}

export interface HgBattle {
  cls?: number // absent : créature sauvage
  species?: number
  double: boolean
  frontier: boolean
  ground: number
  night: boolean
}

export type Place = 'herbe' | 'eau' | 'grotte'

export const placeOf = (ground: number): Place => (ground === 7 ? 'eau' : ground === 5 ? 'grotte' : 'herbe')

/** L'effet du lieu : deux par terrain (jour, nuit), les dresseurs six plus loin. */
export function placeEffect(q: HgBattle): number {
  const place = { herbe: 0, eau: 2, grotte: 4 }[placeOf(q.ground)]
  return place + (q.night ? 1 : 0) + (q.cls === undefined ? 0 : 6)
}

const PLAIN = { trainer: 41, wild: 42, multi: 35, double: 37, doubleWild: 38 }

export function chooseEffect(t: HgChoiceTables, q: HgBattle): number {
  let rank: number
  if (q.cls === undefined) {
    rank = t.species.get(q.species ?? 0) ?? PLAIN.wild
    if (rank >= PLAIN.wild && q.double) rank = PLAIN.doubleWild
  } else {
    rank = t.classes.get(q.cls) ?? PLAIN.trainer
    // le rival, les Champions et les grands noms gardent leur entrée
    const own = (rank >= 29 && rank <= 34) || rank === 43 || rank === 44
    if (q.frontier) rank = rank === 39 ? rank : q.double ? PLAIN.double : PLAIN.multi
    else if (!own && q.double) rank = PLAIN.double
  }
  return t.effects[rank] ?? placeEffect(q)
}

// ----- Les tables des effets du lieu -----

/** Quatre suites de 24 carrés à la file : les deux de la grotte encadrent celle de la nuit, le jour ferme. */
function findBlocks(b: Buffer): Pick<HgPlaceTables, 'land' | 'cave'> | null {
  for (let at = 0; at + 96 <= b.length; at += 4) {
    const run = (j: number): number[] => [...b.subarray(at + j * 24, at + j * 24 + 24)]
    const distinct = (v: number[], below: number): boolean => v.every((n) => n < below) && new Set(v).size === v.length
    if (!distinct(run(1), 24) || !distinct(run(3), 24) || !distinct([...run(0), ...run(2)], 48)) continue
    return { cave: { a: run(2), b: run(0) }, land: { night: run(1), day: run(3) } }
  }
  return null
}

/** L'ordre des huit colonnes, rangé juste après la longue table des fonctions d'effet. */
function findColumns(b: Buffer): number[] | null {
  const code = (at: number): boolean => {
    const v = b.readUInt32LE(at)
    return (v & 1) === 1 && v >>> 24 === 2
  }
  let pointers = 0
  for (let at = 0; at + 8 <= b.length; at += 4) {
    const bytes = [...b.subarray(at, at + 8)]
    if (pointers >= 40 && bytes[0] === 0 && bytes.every((v) => v < 8) && new Set(bytes).size === 8) return bytes
    pointers = code(at) ? pointers + 1 : 0
  }
  return null
}

const placeOfRom = new WeakMap<NdsRom, HgPlaceTables>()

export function placeTables(rom: NdsRom): HgPlaceTables {
  const known = placeOfRom.get(rom)
  if (known) return known
  let blocks: ReturnType<typeof findBlocks> = null
  let columns: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !(blocks && columns); i++) {
    const b = readOverlay(rom, i)
    blocks ??= findBlocks(b)
    columns ??= findColumns(b)
  }
  if (!blocks || !columns) throw new Error('ordres des carrés absents')
  const out: HgPlaceTables = { ...blocks, columns }
  placeOfRom.set(rom, out)
  return out
}

// ----- Les images -----

export function placeArt(rom: NdsRom, effect: number): EncounterArt {
  const a = archive(rom, ['a/1/0/9'], 242, { 1: 'RLCN', 4: 'RGCN', 6: 'RECN', 7: 'RGCN', 9: 'RECN', 160: 'RLCN', 162: 'RCSN', 165: 'RCSN' })
  const images: Record<string, Placed> = {}
  const sprite = (tiles: number, cells: number, pose = 0): Placed => cellImage(a[cells], a[tiles], palette(a[1]), pose)
  if (effect === 2 || effect === 3)
    for (const [name, tiles, map] of [['wave', 161, 162], ['bubbles', 164, 165]] as const) {
      const plane = drawScreen(canvas(256, 512), readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[160]) }, 0, 0, 32, 64)
      images[name] = { ...plane, x: 0, y: 0 }
    }
  if ([6, 8, 10, 11, 38].includes(effect)) images.small = sprite(4, 6)
  if ([7, 9, 37].includes(effect))
    for (const [name, pose] of [['ball', 0], ['ballTop', 1], ['ballBottom', 2]] as const) images[name] = sprite(7, 9, pose)
  return { images, particles: [], ink: null }
}

// ----- Le tout -----

/** Images et tables de l'effet : portraits (12 à 33), entrées spéciales (34 à 36 et 39 à 46), sinon le lieu. */
export function effectArt(rom: NdsRom, effect: number, female: boolean): { tables: HgTables; art: EncounterArt } {
  if (effect >= 12 && effect <= 33) return { tables: vsTables(rom), art: vsArt(rom, effect, female) }
  if ((effect >= 34 && effect <= 36) || effect >= 39) return { tables: specialTables(rom), art: specialArt(rom, effect, female) }
  return { tables: placeTables(rom), art: placeArt(rom, effect) }
}

export function hgssEncounter(rom: NdsRom, q: HgBattle, female: boolean): { spec: EncounterSpec; art: EncounterArt; place: Place; effect: number } {
  const effect = chooseEffect(hgChoiceTables(rom), q)
  const { tables, art } = effectArt(rom, effect, female)
  const spec: EncounterSpec = { id: 'herbe-bas', tables: { camera: [], balls: [], fan: [], columns: [], burst: 0 }, hg: { effect, tables } }
  return { spec, art, place: placeOf(q.ground), effect }
}

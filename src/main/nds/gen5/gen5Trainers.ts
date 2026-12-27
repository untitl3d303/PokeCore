// Dresseurs d'Unys : fiche de 20 octets et équipe de chaque dresseur, noms, classes, phrases de combat.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readText } from '../ndsText'
import type { DsTrainer, DsTrainerMon } from '../gen4/gen4TrainerData'

const TEXTS = 'a/0/0/2'
const DATA = 'a/0/9/1'
const PARTIES = 'a/0/9/2'
export const MESSAGE_TABLE = 'a/0/8/9' // paires (dresseur, moment), dans l'ordre des phrases
export const MESSAGE_STARTS = 'a/0/9/0' // par dresseur : position (en octets) de sa première paire
/** Images de face des dresseurs : huit fichiers par image. */
export const GEN5_TRAINER_PICS = 'a/0/7/1'
export const GEN5_PIC_FILES = 8
export const MESSAGE_TEXT = 381
const NAME_TEXT = 382
const CLASS_TEXT = 383

/** Moments des phrases : avant le combat, dresseur battu, reparler après, joueur battu. */
export const GEN5_MSG = { start: 0, lose: 1, after: 2, win: 8 } as const

export interface Gen5TrainerMon extends DsTrainerMon {
  override: number // sexe (quartet bas) et talent (quartet haut), 0 = au choix du jeu
}

export interface Gen5Trainer extends DsTrainer {
  style: number // 0 simple, 1 double, 2 triple, 3 rotatif
  heals: boolean // soigne l'équipe après le combat
  money: number
  reward: number // objet donné après le combat, 0 = aucun
  party: Gen5TrainerMon[]
}

export interface Gen5Message {
  kind: number
  text: string
}

export interface Gen5Trainers {
  trainers: Gen5Trainer[]
  names: string[]
  classes: string[]
  messages: Gen5Message[][] // par dresseur
  female: boolean[] | null // par classe
  pics: number[] | null // par classe : numéro d'image de face
}

const monSize = (format: number): number => 8 + (format & 1 ? 8 : 0) + (format & 2 ? 2 : 0)

export function parseGen5Trainer(id: number, d: Buffer, p: Buffer): Gen5Trainer {
  // La fiche 0 est un trou : 16 octets, 6 pour l'équipe.
  if (id === 0 && d.length === 16) return { id, cls: 0, items: [], ai: 0, double: false, style: 0, heals: false, money: 0, reward: 0, party: [] }
  const [format, cls, style, count] = d
  if (d.length !== 20 || format > 3 || style > 3 || p.length !== count * monSize(format)) throw new Error(`fiche de dresseur ${id} : longueurs inattendues`)
  const party = Array.from({ length: count }, (_, i): Gen5TrainerMon => {
    let o = i * monSize(format)
    const u = (): number => ((o += 2), p.readUInt16LE(o - 2))
    const ivScale = p[o]
    const override = p[o + 1]
    const level = p[o + 2]
    o += 4
    const species = u()
    const form = u()
    const item = format & 2 ? u() : 0
    const moves = format & 1 ? [u(), u(), u(), u()].filter((m) => m > 0) : []
    return { ivScale, override, level, species, form, item, moves }
  })
  const items = [0, 1, 2, 3].map((i) => d.readUInt16LE(4 + i * 2)).filter((v) => v > 0)
  return { id, cls, items, ai: d.readUInt32LE(12), double: style === 1, style, heals: d[16] !== 0, money: d[17], reward: d.readUInt16LE(18), party }
}

/** Argent gagné en battant ce dresseur : argent x 4 x niveau du dernier de son équipe. */
export const gen5Prize = (t: Gen5Trainer): number => t.money * 4 * (t.party[t.party.length - 1]?.level ?? 0)

export type Gen5Difficulty = 'facile' | 'normal' | 'difficile'

/** Niveau d'un monstre de dresseur selon le mode ; `shift` = `levelShift` de la zone du combat. Jamais les sauvages. */
export const gen5TrainerLevel = (level: number, shift: number, mode: Gen5Difficulty): number =>
  mode === 'normal' ? level : Math.min(100, Math.max(1, mode === 'facile' ? level - shift : level + shift))

// Codes de fin de page restés dans le texte (suivis d'un nombre d'arguments nul) : une nouvelle page commence.
const clean = (s: string): string => s.replace(/[\ube00-\ube02]\u0000/g, '\f').replace(/\f+$/, '').replace(/\f\n/g, '\f')

export function parseGen5Messages(trainers: number, table: Buffer, starts: Buffer, lines: string[]): Gen5Message[][] {
  if (table.length !== lines.length * 4 || starts.length !== trainers * 2) throw new Error('phrases des dresseurs : longueurs inattendues')
  const out: Gen5Message[][] = Array.from({ length: trainers }, () => [])
  lines.forEach((text, i) => {
    const id = table.readUInt16LE(i * 4)
    const list = out[id]
    if (!list) throw new Error(`phrase ${i} : dresseur ${id} inconnu`)
    if (!list.length && starts.readUInt16LE(id * 2) !== i * 4) throw new Error(`phrases du dresseur ${id} : position inattendue`)
    list.push({ kind: table.readUInt16LE(i * 4 + 2), text: clean(text) })
  })
  return out
}

// Table des classes dans le code : une entrée de 4 octets par classe (image u8, sexe u8, musique de rencontre u16).
// Forme : elle commence par le héros (image 0, sexe 0) puis l'héroïne (image 1, sexe 1), musiques d'au moins 1000.
export function findGen5ClassTables(b: Buffer, classes: number): { female: boolean[]; pics: number[]; eyes: number[] }[] {
  const ok = (o: number): boolean => b[o + 1] <= 2 && b.readUInt16LE(o + 2) >= 1000 && b.readUInt16LE(o + 2) < 3000
  const found: { female: boolean[]; pics: number[]; eyes: number[] }[] = []
  next: for (let o = 0; o + classes * 4 <= b.length; o += 4) {
    if (b[o] !== 0 || b[o + 1] !== 0 || b[o + 4] !== 1 || b[o + 5] !== 1) continue
    for (let i = 0; i < classes; i++) if (!ok(o + i * 4)) continue next
    const rows = Array.from({ length: classes }, (_, i) => o + i * 4)
    found.push({ female: rows.map((at) => b[at + 1] === 1), pics: rows.map((at) => b[at]), eyes: rows.map((at) => b.readUInt16LE(at + 2)) })
  }
  return found
}

function classTable(rom: NdsRom, classes: number): { female: boolean[]; pics: number[] } | null {
  const hits = findGen5ClassTables(readArm9(rom), classes)
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findGen5ClassTables(readOverlay(rom, i), classes))
  return hits.length === 1 ? hits[0] : null
}

const cache = new WeakMap<NdsRom, Gen5Trainers>()

export function readGen5Trainers(rom: NdsRom): Gen5Trainers {
  let got = cache.get(rom)
  if (got) return got
  const d = rom.narc(DATA)
  const p = rom.narc(PARTIES)
  const texts = rom.narc(TEXTS)
  const names = readText(texts[NAME_TEXT])
  const classes = readText(texts[CLASS_TEXT])
  if (p.length !== d.length || names.length !== d.length) throw new Error('dresseurs : les fiches, les équipes et les noms ne vont pas ensemble')
  const table = classTable(rom, classes.length)
  got = {
    trainers: d.map((b, i) => parseGen5Trainer(i, b, p[i])),
    names,
    classes,
    messages: parseGen5Messages(d.length, rom.narc(MESSAGE_TABLE)[0], rom.narc(MESSAGE_STARTS)[0], readText(texts[MESSAGE_TEXT])),
    female: table?.female ?? null,
    pics: table?.pics ?? null
  }
  cache.set(rom, got)
  return got
}

export interface Gen5ClassMusic {
  eyes: number[] // par classe : séquence jouée quand le dresseur vous voit
  group: Map<number, number> // classe à part -> rang de sa musique de combat
}

// Classes à part (Champions, Conseil 4, rival...) : entrées {classe, musique de combat, socle} de 3 octets, même socle
// partout. Au moins 25 de suite, classes toutes différentes.
export function findGen5SpecialClasses(b: Buffer, classes: number): Map<number, number>[] {
  const found: Map<number, number>[] = []
  for (let o = 0; o + 75 <= b.length; o++) {
    const stand = b[o + 2]
    const run = new Map<number, number>()
    for (let p = o; p + 3 <= b.length && b[p + 2] === stand && b[p] < classes && b[p + 1] < 15 && !run.has(b[p]); p += 3) run.set(b[p], b[p + 1])
    if (run.size < 25 || new Set(run.values()).size < 10) continue
    found.push(run)
    o += run.size * 3 - 1
  }
  return found
}

const music = new WeakMap<NdsRom, Gen5ClassMusic>()

export function gen5ClassMusic(rom: NdsRom): Gen5ClassMusic {
  let got = music.get(rom)
  if (got) return got
  const classes = readGen5Trainers(rom).classes.length
  const codes = [readArm9(rom), ...Array.from({ length: overlayCount(rom) }, (_, i) => readOverlay(rom, i))]
  const eyes = codes.flatMap((b) => findGen5ClassTables(b, classes).map((t) => t.eyes))
  const special = codes.flatMap((b) => findGen5SpecialClasses(b, classes))
  if (eyes.length !== 1 || special.length !== 1) throw new Error(`musiques des dresseurs : ${eyes.length} table(s) de classes, ${special.length} de classes à part`)
  music.set(rom, (got = { eyes: eyes[0], group: special[0] }))
  return got
}

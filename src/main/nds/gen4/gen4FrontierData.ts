// Données de la Zone de Combat (Platine et HeartGold) : dresseurs, fiches de créatures, fiches du Hall, textes de
// la Tour et petites tables du code. Archives, banques et tables sont reconnues à leur forme, jamais à un numéro.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export interface DsFrontierTrainer {
  cls: number
  sets: number[] // numéros de fiches
}

export interface DsFrontierSheet {
  species: number // numéro national
  moves: number[]
  evFlags: number // un bit par statistique : PV, attaque, défense, vitesse, atq. spé., déf. spé.
  nature: number
  item: number // numéro d'objet DS, 0 = aucun
  form: number
}

export interface DsFrontierData {
  trainers: DsFrontierTrainer[]
  names: string[]
  /** 3 phrases par dresseur : avant le combat, quand il gagne, quand il perd. */
  messages: string[]
  sheets: DsFrontierSheet[]
  hall: DsFrontierSheet[]
  counter: string[] // comptoir de la Tour
  room: string[] // salle de combat de la Tour
  pools: [number, number][] // dresseurs des séries 1 à 8 (premier, dernier)
  bossPools: [number, number][] // 7e combat des séries 1 à 8
  brains: [number, number] // Cerveau de la Tour : argent, or
  reserved: number[] // objets donnés quand les fiches ont trop d'objets en double
  towerPoints: number[] // points de combat par numéro de série (Solo, Duo)
  banned: number[] // espèces interdites
}

const SHEET = 16
const BRAINS = 10 // 5 Cerveaux en deux fiches chacun, en fin de liste
const PARTNERS = 5 // juste avant eux

interface Archive {
  path: string
  lengths: number[]
}

// Archives de 100 à 1500 petits fichiers : seuls l'en-tête et la table des longueurs sont lus.
function archives(rom: NdsRom): Archive[] {
  const out: Archive[] = []
  const seen = new Set<number>()
  for (const [path, [start]] of rom.files) {
    if (seen.has(start)) continue
    seen.add(start)
    const h = rom.read(start, 28)
    if (h.length < 28 || h.toString('latin1', 0, 4) !== 'NARC') continue
    const n = h.readUInt16LE(24)
    if (n < 100 || n > 1500) continue
    const t = rom.read(start + 28, n * 8)
    const lengths = Array.from({ length: n }, (_, i) => t.readUInt32LE(i * 8 + 4) - t.readUInt32LE(i * 8))
    if (lengths.every((l) => l >= 4 && l <= 1024 && l % 4 === 0)) out.push({ path, lengths })
  }
  return out
}

function parseTrainer(d: Buffer): DsFrontierTrainer | null {
  const n = d.readUInt16LE(2)
  if (d.length !== Math.ceil((4 + 2 * n) / 4) * 4) return null
  return { cls: d.readUInt16LE(0), sets: Array.from({ length: n }, (_, i) => d.readUInt16LE(4 + 2 * i)) }
}

export function parseSheet(d: Buffer): DsFrontierSheet | null {
  const u = (o: number): number => d.readUInt16LE(o)
  const moves = [2, 4, 6, 8].map(u)
  const s = { species: u(0), moves: moves.filter((m) => m > 0), evFlags: d[10], nature: d[11], item: u(12), form: u(14) }
  return d.length === SHEET && s.species <= 493 && moves.every((m) => m <= 467) && s.evFlags < 64 && s.nature < 25 && s.item < 540 && s.form < 32 ? s : null
}

const folder = (p: string): string => p.slice(0, p.lastIndexOf('/'))

function readArchives(rom: NdsRom): Pick<DsFrontierData, 'trainers' | 'sheets' | 'hall'> {
  const all = archives(rom)
  // Dresseurs : la plus longue liste (la version d'avant Platine, plus courte, est aussi dans la ROM).
  let trainers: DsFrontierTrainer[] = []
  let home = ''
  for (const a of all) {
    if (a.lengths.length <= trainers.length || a.lengths.every((l) => l === SHEET)) continue
    const got = rom.narc(a.path).map(parseTrainer)
    // Les Cerveaux des autres bâtiments n'ont pas de fiches, mais presque tous les dresseurs en ont.
    if (got.every((t) => t !== null) && got.filter((t) => t.sets.length > 0).length > got.length * 0.9) [trainers, home] = [got as DsFrontierTrainer[], a.path]
  }
  const max = Math.max(0, ...trainers.flatMap((t) => t.sets))
  const sheetSets = all
    .filter((a) => a.lengths.every((l) => l === SHEET))
    .flatMap((a) => {
      const got = rom.narc(a.path).map(parseSheet)
      return got.every((s) => s !== null) ? [{ path: a.path, sheets: got as DsFrontierSheet[] }] : []
    })
  // Fiches : rangées dans le même dossier que leurs dresseurs ; Hall : l'autre liste de fiches, d'une autre taille.
  const mine = sheetSets.filter((s) => folder(s.path) === folder(home) && s.sheets.length > max)
  if (mine.length !== 1) throw new Error('Zone de Combat : fiches introuvables')
  const hall = sheetSets.filter((s) => s.sheets.length !== mine[0].sheets.length)
  if (hall.length !== 1) throw new Error('Zone de Combat : fiches du Hall introuvables')
  return { trainers, sheets: mine[0].sheets, hall: hall[0].sheets }
}

function readTexts(rom: NdsRom, trainers: number): Pick<DsFrontierData, 'names' | 'messages' | 'counter' | 'room'> {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const only = (what: string, got: string[][]): string[] => {
    if (got.length !== 1) throw new Error(`Zone de Combat : banque de texte introuvable (${what})`)
    return got[0]
  }
  // Salle de combat : 23 lignes, les trois questions d'entre deux combats y sont deux fois.
  const rooms = banks.flatMap((b, i) => (b.length === 23 && b[1].trim() !== '' && [1, 2, 3].every((k) => b[k] === b[k + 5]) ? [i] : []))
  const room = only('salle', rooms.map((i) => banks[i]))
  const counter = banks[rooms[0] - 1] // le comptoir est rangé juste avant
  if (counter?.length !== 133) throw new Error('Zone de Combat : banque de texte introuvable (comptoir)')
  return {
    names: only('noms', banks.filter((b) => b.length === trainers)).map((n) => n.replace(/\{[^}]*\}/g, '').trim()),
    messages: only('phrases', banks.filter((b) => b.length === trainers * 3)),
    counter,
    room
  }
}

// Paliers de dresseurs : deux tables de 8 paires (premier, dernier ; la 8e paire est le fourre-tout) l'une derrière l'autre, qui finissent au même
// dresseur, le dernier avant les partenaires et les Cerveaux. Les autres petites tables sont autour.
function readTables(rom: NdsRom, trainers: number): Pick<DsFrontierData, 'pools' | 'bossPools' | 'reserved' | 'towerPoints' | 'banned'> {
  const code = readArm9(rom)
  const last = trainers - BRAINS - PARTNERS - 1
  const table = (o: number): [number, number][] | null => {
    const t = Array.from({ length: 8 }, (_, k): [number, number] => [code.readUInt16LE(o + k * 4), code.readUInt16LE(o + k * 4 + 2)])
    return t[7][1] === last && t.every(([a, b], k) => a < b && (k === 0 || k === 7 || (a > t[k - 1][0] && b > t[k - 1][1]))) ? t : null
  }
  const found: number[] = []
  for (let o = 64; o + 64 <= code.length; o += 4) {
    if (code.readUInt16LE(o) === 0 && code.readUInt16LE(o + 30) === last && table(o) && table(o + 32)) found.push(o)
  }
  if (found.length !== 1) throw new Error('Zone de Combat : paliers de dresseurs introuvables')
  const at = found[0]
  const reserved = [0, 1, 2, 3].map((k) => code.readUInt16LE(at - 8 + k * 2))
  // Barème : 0 puis des paliers répétés deux à deux (le barème en ligne, lui, monte à chaque rang).
  const points: number[][] = []
  for (let o = at - 64; o + 8 <= at; o++) {
    const t = [...code.subarray(o, o + 8)]
    if (t[0] === 0 && t[1] > 0 && t[1] === t[2] && t[3] === t[4] && t[5] === t[6] && t[7] > t[6] && t[7] <= 20 && t.every((v, k) => k === 0 || v >= t[k - 1])) points.push(t)
  }
  if (points.length !== 1) throw new Error('Zone de Combat : barème introuvable')
  // Espèces interdites : liste croissante qui commence par les premiers légendaires.
  const head = Buffer.from(Uint16Array.of(150, 151, 249, 250, 251).buffer)
  const start = code.indexOf(head)
  const banned: number[] = []
  for (let o = start; start >= 0 && code.readUInt16LE(o) > (banned.at(-1) ?? 0); o += 2) banned.push(code.readUInt16LE(o))
  if (banned.length !== 18) throw new Error('Zone de Combat : espèces interdites introuvables')
  return { pools: table(at)!, bossPools: table(at + 32)!, reserved, towerPoints: points[0], banned }
}

const cache = new WeakMap<NdsRom, DsFrontierData>()

export function readDsFrontier(rom: NdsRom): DsFrontierData {
  let got = cache.get(rom)
  if (got) return got
  const data = readArchives(rom)
  const n = data.trainers.length
  got = { ...data, ...readTexts(rom, n), ...readTables(rom, n), brains: [n - BRAINS, n - BRAINS + 1] }
  cache.set(rom, got)
  return got
}

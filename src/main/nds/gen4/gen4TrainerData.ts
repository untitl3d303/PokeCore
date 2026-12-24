// Dresseurs Platine : fiche (20 octets) et équipe de chaque dresseur, noms, classes, argent par classe.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { isHgss } from '../hgss/hgssRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { trainerClassCount, trainerClassNames } from './gen4Trainers'

export interface DsTrainerMon {
  ivScale: number // 0 à 255 : IV = ivScale * 31 / 255
  level: number
  species: number // numéro national
  form: number
  item: number // numéro d'objet DS, 0 = aucun
  moves: number[] // attaques imposées (vide = celles de son niveau)
  override?: number // HeartGold : sexe (quartet bas) et talent (quartet haut) imposés, 0 = aucun
  capsule?: number // capsule de sceaux toute prête à la sortie de la Ball
}

export interface DsTrainer {
  id: number
  cls: number
  items: number[] // objets utilisés en combat
  ai: number
  double: boolean
  party: DsTrainerMon[]
}

export interface DsTrainers {
  trainers: DsTrainer[]
  names: string[]
  classes: string[]
  prizeMul: number[] | null // multiplicateur d'argent par classe
  female: boolean[] | null // classe féminine (sert au tirage des monstres du dresseur)
}

/** Taille d'un monstre selon le format : bit 0 = attaques imposées, bit 1 = objet tenu. */
const monSize = (type: number): number => 8 + (type & 1 ? 8 : 0) + (type & 2 ? 2 : 0)

export function parseTrainer(id: number, d: Buffer, p: Buffer, hgss = false): DsTrainer {
  const type = d[0]
  const count = d[3]
  if (d.length !== 20 || type > 3 || (count > 0 && p.length !== Math.ceil((count * monSize(type)) / 4) * 4)) throw new Error(`fiche de dresseur ${id} : longueurs inattendues`)
  const party: DsTrainerMon[] = []
  for (let i = 0; i < count; i++) {
    let o = i * monSize(type)
    const u = (): number => ((o += 2), p.readUInt16LE(o - 2))
    const first = u() // HeartGold : l'octet haut n'est pas la force mais le sexe et le talent imposés
    const level = u()
    const raw = u()
    const item = type & 2 ? u() : 0
    const moves = type & 1 ? [u(), u(), u(), u()].filter((m) => m > 0) : []
    const capsule = u() // capsule de sceaux toute prête (0 : aucune)
    const iv = hgss ? { ivScale: first & 0xff, override: first >> 8 } : { ivScale: first }
    party.push({ ...iv, level, species: raw & 0x3ff, form: raw >> 10, item, moves, ...(capsule ? { capsule } : {}) })
  }
  const items = [0, 1, 2, 3].map((i) => d.readUInt16LE(4 + i * 2)).filter((v) => v > 0)
  return { id, cls: d[1], items, ai: d.readUInt32LE(12), double: d.readUInt32LE(16) === 2, party }
}

// Table d'argent : un octet par classe, dans un module de code ; repérée par sa forme (héros 0, 0 puis cinq classes à 4).
function prizeTable(rom: NdsRom, classes: number): number[] | null {
  const found: number[][] = []
  for (let i = 0; i < overlayCount(rom); i++) {
    const b = readOverlay(rom, i)
    for (let o = 0; o + classes <= b.length; o += 4) {
      if (b[o] || b[o + 1] || [2, 3, 4, 5, 6].some((k) => b[o + k] !== 4)) continue
      const t = [...b.subarray(o, o + classes)]
      if (t.every((v) => v <= 60)) found.push(t)
    }
  }
  return found.length === 1 ? found[0] : null
}

// HeartGold : la table d'argent est une suite de paires (classe, multiplicateur), une par classe, dans un module de code.
function prizePairs(rom: NdsRom, classes: number): number[] | null {
  const found: number[][] = []
  for (let i = 0; i < overlayCount(rom); i++) {
    const b = readOverlay(rom, i)
    for (let o = 0; o + classes * 4 <= b.length; o += 4) {
      const t: number[] = []
      let n = 0
      for (; n < classes; n++) {
        const cls = b.readUInt16LE(o + n * 4)
        const mul = b.readUInt16LE(o + n * 4 + 2)
        if (cls >= classes || mul > 60 || t[cls] !== undefined) break
        t[cls] = mul
      }
      if (n === classes) found.push(t)
    }
  }
  return found.length === 1 ? found[0] : null
}

// Sexe de chaque classe (0 homme, 1 femme, 2 autre), table du code principal repérée par son début : héros, héroïne,
// Gamin, Fillette, Campeur, Pique-Nique, Scout, Aroma, Jumelles...
const GENDER_HEAD = Buffer.from([0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0])

function femaleTable(rom: NdsRom, classes: number): boolean[] | null {
  const code = readArm9(rom)
  const found: boolean[][] = []
  for (let at = code.indexOf(GENDER_HEAD); at >= 0; at = code.indexOf(GENDER_HEAD, at + 1)) {
    const t = code.subarray(at, at + classes)
    if (t.length === classes && t.every((v) => v <= 2)) found.push([...t].map((v) => v === 1))
  }
  return found.length === 1 ? found[0] : null
}

const cache = new WeakMap<NdsRom, DsTrainers>()

export function readDsTrainers(rom: NdsRom): DsTrainers {
  let got = cache.get(rom)
  if (got) return got
  const d = rom.narc('poketool/trainer/trdata.narc')
  const p = rom.narc('poketool/trainer/trpoke.narc')
  const names = rom.narc(TEXT_ARCHIVE).map(readGen4Text).filter((t) => t.length === d.length)
  if (names.length !== 1) throw new Error('banque de texte introuvable : noms des dresseurs')
  // {?1e0}{?1e1} : ligature propre au jeu (« PK MN » Ranger), retirée
  const classes = trainerClassNames(rom).map((c) => c.replace(/\{[^}]*\}/g, '').trim())
  got = {
    trainers: d.map((b, i) => parseTrainer(i, b, p[i], isHgss(rom))),
    names: names[0].map((n) => n.replace(/\{[^}]*\}/g, '').trim()),
    classes,
    prizeMul: (isHgss(rom) ? prizePairs : prizeTable)(rom, trainerClassCount(rom)),
    female: femaleTable(rom, trainerClassCount(rom))
  }
  cache.set(rom, got)
  return got
}

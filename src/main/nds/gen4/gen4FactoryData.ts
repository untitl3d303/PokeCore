// Données de l'Usine de Combat (Platine et HeartGold) : phrases du comptoir, de la salle et de l'écran de location,
// réserves de fiches par série, barème. Tout est reconnu à sa forme, jamais à un numéro.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

/** Réserve : dresseurs concernés (numéro < max), fiches de `first` à `last`, points individuels, meilleure après échanges. */
export interface FactoryPool {
  max: number
  first: number
  last: number
  iv: number
  better: boolean
}

export interface FactoryData {
  counter: string[] // comptoir (34 phrases)
  scene: string[] // salle de combat (40 phrases)
  app: string[] // écran de location et d'échange (27 phrases, 29 à HeartGold : OUI et NON vides)
  types: string[] // noms des 18 types
  pools50: FactoryPool[] // niveau 50 (joueur et adversaires)
  openFoes: FactoryPool[] // niveau libre : adversaires
  openPlayer: FactoryPool[] // niveau libre : créatures proposées
  points: number[] // points de combat par numéro de série (Solo, Duo)
}

const POOLS = 10

function poolTable(b: Buffer, o: number): FactoryPool[] | null {
  const out: FactoryPool[] = []
  for (let k = 0; k < POOLS; k++) {
    const at = o + k * 8
    const p = { max: b.readUInt16LE(at), first: b.readUInt16LE(at + 2), last: b.readUInt16LE(at + 4), iv: b[at + 6], better: b[at + 7] === 1 }
    const prev = out[k - 1]
    if (p.first < 1 || p.first >= p.last || p.last > 950 || p.iv > 31 || b[at + 7] !== (k < 7 ? 1 : 0)) return null
    if (k > 0 && k < 8 && (p.max <= prev.max || p.iv <= prev.iv)) return null
    out.push(p)
  }
  return out[0].iv === 0 && out[7].iv === 31 ? out : null
}

// Trois tables de réserves dans le module des combats de la zone, et le barème (0, puis quatre fois la même valeur...).
function readCode(rom: NdsRom): Pick<FactoryData, 'pools50' | 'openFoes' | 'openPlayer' | 'points'> {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const tables: FactoryPool[][] = []
    for (let o = 0; o + POOLS * 8 <= b.length; o += 2) {
      if (b[o + 6] !== 0 || b[o + 7] !== 1) continue
      const t = poolTable(b, o)
      if (t) tables.push(t)
    }
    if (tables.length !== 3) continue
    const pools50 = tables.find((t) => t[0].first === 1)
    const [openFoes, openPlayer] = tables.filter((t) => t !== pools50).sort((x, y) => x[4].first - y[4].first)
    const points = new Map<string, number[]>()
    for (let o = 0; o + 9 <= b.length; o++) {
      const t = [...b.subarray(o, o + 9)]
      if (t[0] === 0 && t[1] > 0 && t[1] === t[4] && t[2] === t[1] && t[3] === t[1] && t[5] > t[4] && t[6] === t[5] && t[7] > t[6] && t[8] > t[7] && t[8] <= 20) points.set(t.join(), t)
    }
    // l'Arcade a la même forme : le barème de l'Usine est le plus généreux des deux
    const [best] = [...points.values()].sort((x, y) => y[1] - x[1])
    if (!pools50 || !best) break
    return { pools50, openFoes, openPlayer, points: best }
  }
  throw new Error('Usine de Combat : réserves introuvables')
}

export const isFactoryCounter = (b: string[]): boolean => b.length === 34 && b[20] === b[23] && b[21].includes('50') && b[16] !== b[17] && b[19].length < 12

function readTexts(rom: NdsRom): Pick<FactoryData, 'counter' | 'scene' | 'app' | 'types'> {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const only = (what: string, keep: (b: string[]) => boolean): string[] => {
    const got = banks.filter(keep)
    if (got.length !== 1) throw new Error(`Usine de Combat : banque de texte introuvable (${what})`)
    return got[0]
  }
  return {
    counter: only('comptoir', isFactoryCounter),
    // les dix indices donnés avant un combat commencent par les mêmes mots
    scene: only('salle', (b) => b.length === 40 && b[21].trim().length > 20 && new Set(b.slice(21, 31).map((s) => s.slice(0, 20))).size === 1),
    app: only('écran', (b) => (b.length === 27 || b.length === 29) && b.includes('♂') && b[b.indexOf('♂') + 1] === '♀' && b[10] !== b[13]),
    types: only('types', (b) => b.length === 18 && b[0] === 'NORMAL')
  }
}

const cache = new WeakMap<NdsRom, FactoryData>()

export function readDsFactory(rom: NdsRom): FactoryData {
  let got = cache.get(rom)
  if (!got) cache.set(rom, (got = { ...readTexts(rom), ...readCode(rom) }))
  return got
}

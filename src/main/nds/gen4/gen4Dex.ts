// Noms et descriptions Platine au format de la ROM Blanc 2 (NdsNames) : sert aux joueurs sans ROM Blanc 2.
// Les banques sont retrouvées par leur contenu. ROM françaises seulement (comme gen4Names).
import type { NdsNames } from '../ndsNames'
import type { NdsRom } from '../ndsRom'
import { itemNames } from './gen4Icons'
import { readGen4Names, TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export interface Gen4DexTexts extends NdsNames {
  heights: number[] // en dm, index = numéro national
  weights: number[] // en hg
}

type Check = (t: string[]) => boolean

const SPECIES = 494 // numéros 0..493
const MOVES = 468 // 0..467
const ABILITIES = 124 // 0..123
const NATURES = 25

const long = (t: string[], min: number): boolean =>
  t.reduce((a, s) => a + s.length, 0) / t.length > min && t.filter((s) => s.includes('\n')).length > t.length / 2
// Langue française : « les » revient souvent dans un texte de fiche français, pas dans les autres langues.
const french = (t: string[]): boolean => t.filter((s) => /\sles\s/.test(s)).length > t.length / 8
const tenths = (s: string): number => Math.round(parseFloat(s.trim().replace(',', '.')) * 10) || 0

export function readGen4DexTexts(rom: NdsRom): Gen4DexTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const find = (what: string, ok: Check, last = false): string[] => {
    const hits = banks.filter(ok)
    const hit = last ? hits[hits.length - 1] : hits[0]
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  const base = readGen4Names(rom)
  return {
    species: base.species.slice(0, SPECIES),
    moves: base.moves.slice(0, MOVES),
    // la banque des descriptions d'objets a la même taille et vient avant : les attaques sont la dernière
    moveDescs: find('descriptions des attaques', (t) => t.length === MOVES && long(t, 25) && french(t), true),
    abilities: find('talents', (t) => t.length === ABILITIES && t[1] === 'Puanteur'),
    abilityDescs: find('descriptions des talents', (t) => t.length === ABILITIES && long(t, 20)),
    items: itemNames(rom),
    natures: find('natures', (t) => t.length === NATURES && t[0] === 'Hardi'),
    categories: find('catégories', (t) => t.length === SPECIES && / Graine$/.test(t[1])),
    // Diamant et Perle ont laissé leurs fiches dans la ROM : celles de Platine sont les dernières.
    dexTexts: find('fiches', (t) => t.length === SPECIES && long(t, 40) && french(t), true),
    heights: find('tailles', (t) => t.length === SPECIES && /^\s*\d+,\d\s*m$/.test(t[1])).map(tenths),
    weights: find('poids', (t) => t.length === SPECIES && /^\s*\d+,\d\s*kg$/.test(t[1])).map(tenths)
  }
}

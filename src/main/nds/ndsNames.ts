// Noms et descriptions de la ROM DS : fichiers de texte (a/0/0/2) retrouvés par leur structure.
// Les numéros de fichier de la version USA servent de premier essai ; sinon on cherche par nombre de chaînes et contenu.
// Les sauts de ligne des descriptions sont gardés (\n), les variables supprimées ; les noms n'ont jamais de \n.
import type { NdsRom } from './ndsRom'
import { readText } from './ndsText'

export interface NdsNames {
  species: string[] // index = numéro national 0..649
  moves: string[] // 0..559
  moveDescs: string[]
  abilities: string[] // 0..164
  items: string[] // 0..638, mêmes numéros que le simulateur (Restes = 234)
  natures: string[] // 25, ordre du jeu (Hardi, Solo, Brave...)
  abilityDescs: string[]
  categories: string[] // « Monstre Graine »
  dexTexts: string[] // texte de fiche, index = numéro national
}

type Check = (s: string[]) => boolean

const nonEmpty = (s: string[], from: number, to: number): boolean => {
  for (let i = from; i <= to; i++) if (!s[i] || !s[i].trim()) return false
  return true
}
const allShort = (s: string[], to: number, max: number): boolean => {
  for (let i = 1; i <= to; i++) if (s[i].length > max || s[i].includes('\n')) return false
  return true
}
const average = (s: string[], to: number): number => {
  let t = 0
  for (let i = 1; i <= to; i++) t += s[i].length
  return t / to
}
const hasNewlines = (s: string[], to: number): boolean => {
  let k = 0
  for (let i = 1; i <= to; i++) if (s[i].includes('\n')) k++
  return k > to / 2
}
const hasLower = (s: string): boolean => s !== s.toUpperCase()

const isSpecies: Check = (s) => s.length >= 650 && s.length <= 700 && nonEmpty(s, 1, 649) && allShort(s, 649, 12) && hasLower(s[25])
const isCategories: Check = (s) => s.length === 650 && nonEmpty(s, 1, 649) && s.every((x) => ![...x].some((c) => c.charCodeAt(0) > 0x24f))
const isDex: Check = (s) => s.length >= 650 && nonEmpty(s, 1, 649) && average(s, 649) > 40 && hasNewlines(s, 649)
const isMoveNames: Check = (s) => s.length >= 560 && s.length <= 570 && nonEmpty(s, 1, 559) && allShort(s, 559, 24)
const isMoveDescs: Check = (s) => s.length >= 560 && s.length <= 570 && nonEmpty(s, 1, 559) && hasNewlines(s, 559) && average(s, 559) > 25
const isItemNames: Check = (s) => s.length >= 639 && s.length <= 650 && nonEmpty(s, 1, 100) && allShort(s, 638, 20) && hasLower(s[1])
const isNatures: Check = (s) => s.length === 25 && nonEmpty(s, 0, 24) && allShort(s, 24, 12) && hasLower(s[0])
const isAbilityNames: Check = (s) => s.length >= 165 && s.length <= 170 && nonEmpty(s, 1, 164) && allShort(s, 164, 20)
const isAbilityDescs: Check = (s) => s.length >= 165 && s.length <= 170 && nonEmpty(s, 1, 164) && hasNewlines(s, 164) && average(s, 164) > 20

// Essaie le numéro connu, puis cherche dans tous les fichiers de la bonne taille ; s'arrête à l'échec.
function bank(rom: NdsRom, guess: number, min: number, max: number, ok: Check, name: string): string[] {
  const files = rom.narc('a/0/0/2')
  const tryFile = (i: number): string[] | null => {
    const b = files[i]
    if (!b || b.length < 0x14) return null
    const n = b.readUInt16LE(2)
    if (n < min || n > max) return null
    const s = readText(b)
    return ok(s) ? s : null
  }
  const first = tryFile(guess)
  if (first) return first
  for (let i = 0; i < files.length; i++) {
    const s = tryFile(i)
    if (s) return s
  }
  throw new Error(`textes introuvables dans la ROM : ${name}`)
}

export function readNdsNames(rom: NdsRom): NdsNames {
  return {
    species: bank(rom, 90, 650, 700, isSpecies, 'noms').slice(0, 650),
    moves: bank(rom, 403, 560, 570, isMoveNames, 'attaques'),
    moveDescs: bank(rom, 402, 560, 570, isMoveDescs, 'descriptions des attaques'),
    natures: bank(rom, 27, 25, 25, isNatures, 'natures'),
    items: bank(rom, 64, 639, 650, isItemNames, 'objets'),
    abilities: bank(rom, 374, 165, 170, isAbilityNames, 'talents'),
    abilityDescs: bank(rom, 375, 165, 170, isAbilityDescs, 'descriptions des talents'),
    categories: bank(rom, 464, 650, 650, isCategories, 'catégories'),
    dexTexts: bank(rom, 442, 650, 800, isDex, 'fiches')
  }
}

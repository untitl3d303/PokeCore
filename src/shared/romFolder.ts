// Dossier de ROM choisi par le joueur : ce qui y a été trouvé, et l'ordre dans lequel on choisit.

/** Une case par jeu : les régions, la ROM DS facultative (Blanc 2 ou Noir 2) et la ROM 3DS (Ultra-Soleil ou Ultra-Lune). */
export const ROM_SLOTS = ['kanto', 'hoenn', 'sinnoh', 'johto', 'ds', 'ultra'] as const
export type RomSlot = (typeof ROM_SLOTS)[number]

export interface FoundRom {
  slot: RomSlot
  path: string
  fileName: string
  gameCode: string
  name: string // titre du jeu (français, comme RomInfo.gameName)
  sha1?: string
  depth: number // sous-dossiers entre le dossier choisi et le fichier
}

/** encrypted : ROM 3DS chiffrée ; unsupported : jeu pas géré ; damaged : fichier abîmé ; unreadable : bon jeu mais contenu illisible ; soon : région pas encore ouverte. */
export type IgnoredWhy = 'unsupported' | 'damaged' | 'unreadable' | 'soon' | 'encrypted'

export interface IgnoredRom {
  path: string
  fileName: string
  why: IgnoredWhy
}

export interface FolderReport {
  folder: string
  found: FoundRom[] // par case, la préférée d'abord
  ignored: IgnoredRom[]
  total: number // fichiers ROM regardés
  truncated: boolean // limite de fichiers ou de profondeur atteinte
  gone: boolean // le dossier n'existe plus
}

export interface FolderState {
  folder: string | null
  report: FolderReport | null
}

export interface FolderProgress {
  done: number
  total: number
}

// Jeu le plus connu d'abord quand une case a deux versions (Rouge Feu avant Vert Feuille, HeartGold avant SoulSilver,
// Blanche 2 avant Noire 2 : elle seule ouvre aussi sa région).
const RANK: Record<string, number> = { BPR: 0, BPG: 1, IPK: 0, IPG: 1, IRD: 0, IRE: 1, A2A: 0, A2B: 1 }
const rank = (code: string): number => RANK[code.slice(0, 3)] ?? 2

/**
 * Ordre de préférence : la même ROM que celle perdue (déplacée), Blanche 2 avant Noire 2, la langue du jeu,
 * la version la plus connue, puis le fichier le moins enfoui au nom le plus court (souvent l'original, pas une copie retouchée).
 */
export function compareFound(lang: 'fr' | 'en', lost?: { sha1?: string; code?: string }): (a: FoundRom, b: FoundRom) => number {
  const inLang = (code: string): boolean => (lang === 'fr' ? code[3] === 'F' : code[3] === 'E' || code[3] === 'O') // O : anglais de Blanche 2
  const same = (r: FoundRom): number => (lost?.sha1 ? (r.sha1 === lost.sha1 ? 0 : 1) : lost?.code ? (r.gameCode === lost.code ? 0 : 1) : 0)
  const white = (r: FoundRom): number => (r.slot === 'ds' ? rank(r.gameCode) : 0)
  return (a, b) =>
    same(a) - same(b) ||
    white(a) - white(b) ||
    Number(!inLang(a.gameCode)) - Number(!inLang(b.gameCode)) ||
    rank(a.gameCode) - rank(b.gameCode) ||
    a.depth - b.depth ||
    a.fileName.length - b.fileName.length ||
    a.path.localeCompare(b.path)
}

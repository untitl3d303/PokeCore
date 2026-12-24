// Mots choisis d'Émeraude : numéros (groupe << 9 | indice), types de saisie, phrases et déblocage des groupes.
// Les groupes, les mots, les titres et les consignes sont lus dans la ROM (main/gbaEasyChatScreen.ts).
export const EC_EMPTY = 0xffff
export const EC_GROUP_MONS = 0
export const EC_GROUP_EVENTS = 17
export const EC_GROUP_MOVE_1 = 18
export const EC_GROUP_MOVE_2 = 19
export const EC_GROUP_TRENDY = 20
export const EC_GROUP_NATIONAL = 21

// Types de saisie (VAR_0x8004 du special ShowEasyChatScreen)
export const EC_TYPE = {
  profile: 0, battleStart: 1, battleWon: 2, battleLost: 3, interview: 5, bard: 6, fanClub: 7,
  trendy: 9, gabby: 10, contest: 11, tower: 12, fanQuestion: 14
} as const
// Les autres (lettres, quiz, bonne phrase, apprenti, sondage) restent abandonnés comme avant.
export const EC_HANDLED: number[] = Object.values(EC_TYPE)

export interface ChatTemplate {
  columns: number
  rows: number
  title: string
  instructions: string[]
  confirm: string[]
}

export interface ChatGroup {
  id: number
  name: string
  words: { id: number; text: string }[]
}

// Ce que l'écran de mots affiche : la phrase de départ et les groupes débloqués.
export interface ChatRequest extends ChatTemplate {
  type: number
  words: number[]
  groups: ChatGroup[]
}

export interface GroupUnlock {
  gameClear: boolean
  national: boolean
}

export function groupUnlocked(group: number, u: GroupUnlock): boolean {
  if (group === EC_GROUP_TRENDY) return false // expressions apprises au vieil homme « à la mode », absent ici
  if (group === EC_GROUP_EVENTS || group === EC_GROUP_MOVE_1 || group === EC_GROUP_MOVE_2) return u.gameClear
  if (group === EC_GROUP_NATIONAL) return u.national
  return true
}

export const padWords = (words: number[] | undefined, n: number): number[] => Array.from({ length: n }, (_, i) => words?.[i] ?? EC_EMPTY)
export const isEmptyPhrase = (words: number[]): boolean => words.every((w) => w === EC_EMPTY)
export const phraseChanged = (a: number[], b: number[]): boolean => a.length !== b.length || a.some((w, i) => w !== b[i])

// Phrase en lignes de `columns` mots (comme le jeu) ; les cases vides sont sautées.
export function phraseText(words: number[], columns: number, text: (w: number) => string): string {
  const lines: string[] = []
  for (let i = 0; i < words.length; i += columns) {
    const line = words.slice(i, i + columns).filter((w) => w !== EC_EMPTY).map(text).filter(Boolean).join(' ')
    if (line) lines.push(line)
  }
  return lines.join('\n')
}

// Chanson du barde : deux couplets de 3 mots (2 sur la 1re ligne, 1 sur la 2e).
export function bardText(words: number[], text: (w: number) => string): string {
  const verse = (at: number): string => `${text(words[at])} ${text(words[at + 1])}\n${text(words[at + 2])}`
  return `${verse(0)}\n\n${verse(3)}`
}

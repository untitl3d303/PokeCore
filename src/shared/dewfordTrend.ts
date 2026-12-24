// Phrase à la mode de Myokara (Émeraude, Hall de Myokara) : deux mots choisis, tirés à la 1re lecture comme
// InitDewfordTrend (un mot « conditions », puis un mot « mode de vie » ou « loisirs » à pile ou face), gardés dans la
// sauvegarde. Mots lus dans la ROM (main/gbaEasyChat.ts, cache easychat.json). Numéro d'un mot = groupe << 9 | indice.
// La phrase ne change pas encore (écran des mots choisis : étape Easy Chat), donc jamais « ennuyeuse ».
import { EM_SPECIAL_ONLY } from './specialMap'

export const EM_BUFFER_TRENDY_PHRASE = EM_SPECIAL_ONLY + 129 // BufferTrendyPhraseString -> {STR_VAR_1}
export const EM_TRENDY_PHRASE_BORING = EM_SPECIAL_ONLY + 130 // IsTrendyPhraseBoring -> VAR_RESULT
export const EM_DEEP_LINK_PHRASE = EM_SPECIAL_ONLY + 131 // BufferDeepLinkPhrase -> {STR_VAR_2}
export const EM_HALL_PAINTING = EM_SPECIAL_ONLY + 132 // GetDewfordHallPaintingNameIndex -> VAR_RESULT
export const DEWFORD_SPECIALS = [EM_BUFFER_TRENDY_PHRASE, EM_TRENDY_PHRASE_BORING, EM_DEEP_LINK_PHRASE, EM_HALL_PAINTING]

export const EC_CONDITIONS = 10
export const EC_LIFESTYLE = 12
export const EC_HOBBIES = 13
const MASK_BITS = 9

export type EasyChatWords = Record<number, string[]>
export interface DewfordTrend {
  words: [number, number]
  changed?: boolean // le joueur a déjà proposé une expression
  luck?: number // popularité + tirage de la console (0..65535) : chance des machines à sous (GetSlotMachineId)
}

export const ecWord = (group: number, index: number): number => (group << MASK_BITS) | index
export function ecText(words: EasyChatWords, w: number): string {
  return words[w >> MASK_BITS]?.[w & ((1 << MASK_BITS) - 1)] ?? ''
}

function randomWord(words: EasyChatWords, group: number, rnd: () => number): number {
  const n = words[group]?.length ?? 0
  return ecWord(group, n ? Math.floor(rnd() * n) : 0)
}

export function newTrend(words: EasyChatWords, rnd: () => number = Math.random): DewfordTrend {
  const first = randomWord(words, EC_CONDITIONS, rnd)
  const second = randomWord(words, rnd() < 0.5 ? EC_LIFESTYLE : EC_HOBBIES, rnd)
  return { words: [first, second] }
}

// Réponse d'un special de la phrase à la mode : VAR_RESULT et tampons {STR_VAR_n} (0 = STR_VAR_1).
export function trendSpecial(id: number, trend: DewfordTrend, words: EasyChatWords, rnd: () => number = Math.random): { result: number; str?: Record<number, string> } {
  if (id === EM_BUFFER_TRENDY_PHRASE) return { result: 0, str: { 0: trend.words.map((w) => ecText(words, w)).join(' ') } }
  if (id === EM_DEEP_LINK_PHRASE) return { result: 0, str: { 1: ecText(words, randomWord(words, rnd() < 0.5 ? EC_HOBBIES : EC_LIFESTYLE, rnd)) } }
  if (id === EM_HALL_PAINTING) return { result: (trend.words[0] + trend.words[1]) & 7 }
  return { result: 0 } // IsTrendyPhraseBoring : la phrase ne perd jamais de sa vogue ici
}

// Données des dames de Nénucrique lues dans la ROM d'Émeraude, trouvées par structure (jamais d'adresse) :
// - Dame au quiz : table de 16 pointeurs vers des questions de 9 mots (u16) rangées bout à bout, suivie des 16 réponses puis des 16 lots ;
// - Dame aux services : table de 6 pointeurs vers les listes d'objets aimés (u16, fin 0) bout à bout, suivie des 6 lots ;
//   les 6 phrases de demande (pointeurs vers du texte) précèdent les listes ;
// - Dame des concours : 3 tables de 5 pointeurs (noms des monstres, des qualités, des concours) puis 5 espèces (la dernière : Pikachu, 25).
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'
import { easyChatWord, findEasyChatTable } from './gbaEasyChat'
import type { LilycoveRom } from '@shared/lilycoveLady'

const QUIZ_COUNT = 16
const QUIZ_LEN = 9
const FAVOR_COUNT = 6
const CONTEST_COUNT = 5
const MAX_ITEM = 376
const LOTTERY_KEY = [69, 0, 182, 0, 25, 0, 1, 0] // u16 : PP Plus, Multi Exp, Rappel Max, Master Ball (objets du jeu)

const isItem = (n: number): boolean => n > 0 && n <= MAX_ITEM
const isText = (r: Reader, p: number): boolean => r.isPtr(p) && r.u8(r.off(p)) !== 0xff

export function quizAt(r: Reader, at: number): { questions: number[][]; answers: number[]; prizes: number[] } | null {
  const questions: number[][] = []
  for (let i = 0; i < QUIZ_COUNT; i++) {
    const p = r.u32(at + i * 4)
    if (!r.isPtr(p) || (i > 0 && p !== r.u32(at + (i - 1) * 4) + QUIZ_LEN * 2)) return null
    const q = Array.from({ length: QUIZ_LEN }, (_, k) => r.u16(r.off(p) + k * 2))
    if (q[0] === 0xffff) return null
    questions.push(q)
  }
  const answers = Array.from({ length: QUIZ_COUNT }, (_, i) => r.u16(at + 64 + i * 2))
  const prizes = Array.from({ length: QUIZ_COUNT }, (_, i) => r.u16(at + 96 + i * 2))
  if (!prizes.every(isItem)) return null
  if (!answers.every((a) => a !== 0 && a !== 0xffff)) return null
  return { questions, answers, prizes }
}

export function favorAt(r: Reader, at: number): { lists: number[][]; prizes: number[] } | null {
  const lists: number[][] = []
  let next = 0
  for (let i = 0; i < FAVOR_COUNT; i++) {
    const p = r.u32(at + i * 4)
    if (!r.isPtr(p) || (i > 0 && r.off(p) !== next)) return null
    const list: number[] = []
    let o = r.off(p)
    while (r.u16(o) !== 0) {
      if (!isItem(r.u16(o)) || list.length > 40) return null
      list.push(r.u16(o))
      o += 2
    }
    if (list.length < 3) return null
    next = o + 2
    lists.push(list)
  }
  const prizes = Array.from({ length: FAVOR_COUNT }, (_, i) => r.u16(at + 24 + i * 2))
  return prizes.every(isItem) ? { lists, prizes } : null
}

export function contestAt(r: Reader, at: number): boolean {
  for (let i = 0; i < CONTEST_COUNT * 3; i++) if (!isText(r, r.u32(at + i * 4))) return false
  const sp = Array.from({ length: CONTEST_COUNT }, (_, i) => r.u16(at + 60 + i * 2))
  return sp[4] === 25 && sp.every((s) => s > 0 && s < 440)
}

// Mot du jeu (« mots choisis ») en texte : texte de la ROM, nom d'attaque ou d'espèce
function wordText(r: Reader, table: number, w: number, names: { species: string[]; dexOrder?: number[]; moves: string[] }): string {
  const t = easyChatWord(r, table, w)
  if (t === null) return ''
  if (typeof t === 'string') return t
  if ('move' in t) return names.moves[t.move] ?? ''
  return names.species[names.dexOrder?.[t.species] ?? t.species] ?? ''
}

export function extractLilycove(r: Reader, names: { species: string[]; dexOrder?: number[]; moves: string[] }): LilycoveRom | null {
  const ec = findEasyChatTable(r)
  const size = r.rom.length - 120
  let quiz: ReturnType<typeof quizAt> = null
  let quizAt0 = 0
  let favor: { at: number; data: NonNullable<ReturnType<typeof favorAt>> } | null = null
  let contest = -1
  const contests: number[] = []
  for (let at = 0; at < size; at += 4) {
    if (r.rom[at + 3] !== 0x08) continue
    if (!quiz && (quiz = quizAt(r, at))) {
      quizAt0 = at
      continue
    }
    if (!favor) {
      const f = favorAt(r, at)
      if (f) favor = { at, data: f }
    }
    if (contestAt(r, at)) contests.push(at)
  }
  if (!quiz || !favor || ec === null) return null
  contest = contests.find((c) => c > favor!.at) ?? -1 // les tables de la dame des concours suivent celles de la dame aux services
  if (contest < 0) return null
  // phrases de demande : table de 6 pointeurs de texte qui précède de peu les listes (24 octets, ou 26 avec l'alignement)
  const firstList = r.u32(favor.at)
  let requests: string[] | null = null
  for (let at = favor.at - 600; at < favor.at + 4 && !requests; at += 4) {
    if (at < 0 || !Array.from({ length: FAVOR_COUNT }, (_, i) => isText(r, r.u32(at + i * 4))).every(Boolean)) continue
    const gap = r.off(firstList) - (at + 24)
    if (gap < 0 || gap > 2) continue
    requests = Array.from({ length: FAVOR_COUNT }, (_, i) => decode(r, r.off(r.u32(at + i * 4)), true) ?? '')
  }
  if (!requests) return null
  // images des monstres (5) et des dames (3) : u16 juste avant la 1re question du quiz ; lots de la loterie : PP Plus, Multi Exp, Rappel Max, Master Ball
  const q0 = r.off(r.u32(quizAt0))
  const gfx = { mon: Array.from({ length: 5 }, (_, i) => r.u16(q0 - 16 + i * 2)), lady: Array.from({ length: 3 }, (_, i) => r.u16(q0 - 6 + i * 2)) }
  const lot = r.rom.indexOf(Buffer.from(LOTTERY_KEY))
  if (lot < 0 || r.rom.indexOf(Buffer.from(LOTTERY_KEY), lot + 1) >= 0) return null
  const sep = quiz.questions[0].find((w) => quiz!.questions.every((q) => q.includes(w) && q.indexOf(w) >= 3 && q.indexOf(w) <= 5)) ?? 0
  const str = (i: number): string => decode(r, r.off(r.u32(contest + i * 4)), true) ?? ''
  return {
    quiz: quiz.questions.map((q, i) => {
      // la phrase se termine par le mot « ? » (présent dans toutes les questions) ; les mots qui suivent sont les indices à choisir
      const cut = q.indexOf(sep) + 1
      const hints = [...new Set(q.slice(cut).filter((w) => w !== 0xffff))]
      if (!hints.includes(quiz!.answers[i])) hints.push(quiz!.answers[i])
      const text = (w: number): string => wordText(r, ec, w, names)
      return { question: q.slice(0, cut).map(text).filter((t) => t !== '').join(' '), choices: hints.map(text), answer: hints.indexOf(quiz!.answers[i]), prize: quiz!.prizes[i] }
    }),
    favors: favor.data.lists.map((items, i) => ({ request: requests![i], items, prize: favor!.data.prizes[i] })),
    gfx,
    lottery: Array.from({ length: 4 }, (_, i) => r.u16(lot + i * 2)),
    contest: Array.from({ length: CONTEST_COUNT }, (_, i) => ({
      mon: str(i),
      quality: str(CONTEST_COUNT + i),
      contest: str(CONTEST_COUNT * 2 + i),
      species: r.u16(contest + 60 + i * 2)
    }))
  }
}

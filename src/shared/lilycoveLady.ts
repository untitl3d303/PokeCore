// Dames du Centre de Nénucrique (Émeraude, specials EM364 à EM405) : Dame aux services, Dame au quiz, Dame des concours.
// La dame du jour vient du numéro de dresseur (comme le jeu : (numéro % 6) >> 1) ; l'état est gardé dans la sauvegarde
// (ScriptState.lilycove, absent dans les anciennes parties). Pas d'échange entre joueurs (« mixage ») : à la place, un nouveau jour
// remet les dames « prêtes » (le jeu le fait à chaque mixage). Pas d'écran de mots à saisir : le quiz se joue en choisissant la réponse.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const LADY_QUIZ = 0
export const LADY_FAVOR = 1
export const LADY_CONTEST = 2
export const STATE_READY = 0
export const STATE_COMPLETED = 1
export const STATE_PRIZE = 2
export const GIFT_THRESHOLD = 5
export const VAR_OBJ_GFX_0 = 0x4010
export const VAR_OBJ_GFX_1 = 0x4011
export const VAR_RESULT = 0x800d
export const VAR_ITEM_ID = 0x800e
export const NO_BLOCK = 0xffff

export interface LilycoveRom {
  quiz: { question: string; choices: string[]; answer: number; prize: number }[] // 16 questions : texte, 3 réponses, bonne réponse (0-2), lot
  favors: { request: string; items: number[]; prize: number }[] // 6 demandes : qualité voulue, objets aimés, lot
  contest: { mon: string; quality: string; contest: string; species: number }[] // 5 catégories de concours
  gfx: { lady: number[]; mon: number[] } // images des 3 dames et des 5 monstres de la Dame des concours
  lottery: number[] // lots de la loterie (1 à 4 chiffres qui concordent -> 2 à 5)
}

export interface LilycoveState {
  day: number // jour de la dernière remise « prête »
  lady: number
  favor: { state: number; id: number; best: number; given: number }
  quiz: { state: number; id: number; answer: number } // answer : réponse choisie (-1 = aucune)
  contest: { given: boolean; good: number; other: number; category: number }
}

export const LADY_SPECIALS = Array.from({ length: 42 }, (_, i) => em(364 + i))
export const S = {
  gfx: em(364), id: em(365), favorState: em(366), favorRequest: em(367), anotherGave: em(368), favorItemName: em(369), favorPlayer: em(370),
  didLike: em(371), favorBag: em(372), doesLike: em(373), threshold: em(374), favorPrize: em(375), favorDone: em(376),
  quizState: em(377), quizAuthor: em(378), waiting: em(379), quizShow: em(380), quizAnswer: em(381), isCorrect: em(382), quizPrizeItem: em(383),
  quizDone: em(384), quizAuthorName: em(385), quizPrizeState: em(386), quizClear: em(387), quizBag: em(388), quizClearQA: em(389),
  quizCustom: em(390), quizTakePrize: em(391), mysteryCard: em(392), quizRecord: em(393), quizSetWaiting: em(394), quizCorrectAnswer: em(395),
  quizPrizeName: em(396), quizNew: em(397), onAir: em(398), blockGiven: em(399), contestBuffer: em(400), blockCase: em(401), setGiven: em(402),
  monSpecies: em(403), category: em(404), contestShow: em(405)
}

export interface LadyDeps {
  rom: LilycoveRom
  state: LilycoveState
  itemName: (n: number) => string
  pickItem: () => Promise<number | null> // Sac (toutes les poches) : objet choisi et retiré, null = annulé
  chooseAnswer: (question: string, choices: string[]) => Promise<number> // -1 = annulé
  pickBlock: () => Promise<{ flavors: number[] } | null> // Coffret à blocs : bloc choisi et retiré, null = annulé
  rand: () => number
  ladyWord: string // « Dame » (nom de l'auteur du quiz)
}
export interface LadyCtx {
  vars: Record<number, number>
  buffers: string[]
}

const pick = (n: number, rand: () => number): number => Math.min(n - 1, Math.floor(rand() * n))

export function newLilycoveState(trainerId: number, rom: LilycoveRom, today: number, rand: () => number): LilycoveState {
  const lady = ((trainerId & 0xffff) % 6) >> 1
  const favorId = pick(rom.favors.length, rand)
  return {
    day: today,
    lady,
    favor: { state: STATE_READY, id: favorId, best: pick(rom.favors[favorId].items.length, rand), given: 0 },
    quiz: { state: STATE_READY, id: pick(rom.quiz.length, rand), answer: -1 },
    contest: { given: false, good: 0, other: 0, category: pick(rom.contest.length, rand) }
  }
}

// Nouveau jour : à la place du mixage d'enregistrements du jeu, les dames reviennent « prêtes » (le lot en attente reste dû)
export function newDay(s: LilycoveState, today: number): void {
  if (s.day === today) return
  s.day = today
  if (s.favor.state === STATE_COMPLETED) s.favor.state = STATE_READY
  if (s.quiz.state === STATE_COMPLETED) s.quiz.state = STATE_READY
  s.contest.given = false
  if (s.contest.good === GIFT_THRESHOLD || s.contest.other === GIFT_THRESHOLD) s.contest = { ...s.contest, good: 0, other: 0 }
}

const CONTEST_FLAVOR = [0, 1, 2, 3, 4] // piquant, sec, sucré, amer, acide <-> sang-froid, beauté, grâce, intelligence, robustesse

export async function ladySpecial(id: number, ctx: LadyCtx, d: LadyDeps): Promise<number> {
  const { rom, state: s } = d
  const { vars, buffers } = ctx
  const favor = rom.favors[s.favor.id]
  const quiz = rom.quiz[s.quiz.id]
  const lady = rom.contest[s.contest.category]
  const res = (n: number): number => {
    vars[VAR_RESULT] = n & 0xffff
    return n
  }
  switch (id) {
    case S.gfx:
      vars[VAR_OBJ_GFX_0] = rom.gfx.lady[s.lady] ?? 0
      if (s.lady === LADY_CONTEST) vars[VAR_OBJ_GFX_1] = rom.gfx.mon[s.contest.category] ?? 0
      return res(s.lady === LADY_CONTEST ? 1 : 0)
    case S.id: return res(s.lady)
    // --- Dame aux services ---
    case S.favorState: return res(s.favor.state === STATE_PRIZE ? STATE_PRIZE : s.favor.state === STATE_COMPLETED ? STATE_COMPLETED : STATE_READY)
    case S.favorRequest: buffers[0] = favor.request; return 0
    case S.anotherGave: case S.didLike: return res(0) // pas d'autre joueur
    case S.favorItemName: case S.favorPlayer: return 0
    case S.favorBag: {
      res(0)
      const item = await d.pickItem()
      if (item === null) return 0
      vars[VAR_ITEM_ID] = item
      return res(1)
    }
    case S.doesLike: {
      const item = vars[VAR_ITEM_ID] ?? 0
      buffers[1] = d.itemName(item)
      s.favor.state = STATE_COMPLETED
      const liked = favor.items.includes(item)
      if (liked) s.favor.given++
      if (liked && favor.items[s.favor.best] === item) s.favor.given = GIFT_THRESHOLD
      return res(liked ? 1 : 0)
    }
    case S.threshold: return res(s.favor.given >= GIFT_THRESHOLD ? 1 : 0)
    case S.favorPrize:
      buffers[1] = d.itemName(favor.prize)
      s.favor.state = STATE_PRIZE
      vars[0x8004] = favor.prize
      return res(favor.prize)
    case S.favorDone: {
      const next = pick(rom.favors.length, d.rand)
      s.favor = { state: STATE_COMPLETED, id: next, best: pick(rom.favors[next].items.length, d.rand), given: 0 }
      return 0
    }
    // --- Dame au quiz ---
    case S.quizState: return res(s.quiz.state === STATE_PRIZE ? STATE_PRIZE : s.quiz.state === STATE_COMPLETED ? STATE_COMPLETED : STATE_READY)
    case S.quizAuthor: buffers[0] = d.ladyWord; return res(2) // QUIZ_AUTHOR_LADY : toujours une question du jeu
    case S.waiting: return res(0)
    case S.quizShow: case S.quizAnswer: {
      const a = await d.chooseAnswer(quiz.question, quiz.choices)
      s.quiz.answer = a
      return res(a >= 0 ? 1 : 0)
    }
    case S.isCorrect: return res(s.quiz.answer === quiz.answer ? 1 : 0)
    case S.quizPrizeItem: vars[0x8005] = quiz.prize; return 0
    case S.quizDone: s.quiz.state = STATE_COMPLETED; return 0
    case S.quizAuthorName: buffers[0] = d.ladyWord; return res(1)
    case S.quizPrizeState: s.quiz.state = STATE_PRIZE; return 0
    case S.quizClear: s.quiz.answer = -1; return 0
    case S.quizBag: case S.quizCustom: return res(0) // quiz personnel impossible (pas d'écran de mots) : abandonné
    case S.quizClearQA: case S.quizTakePrize: case S.quizRecord: case S.quizSetWaiting: return 0
    case S.mysteryCard: return res(0)
    case S.quizCorrectAnswer: buffers[2] = quiz.choices[quiz.answer] ?? ''; return 0
    case S.quizPrizeName: buffers[0] = d.itemName(quiz.prize); return 0
    case S.quizNew: s.quiz.id = pick(rom.quiz.length, d.rand); s.quiz.answer = -1; return 0
    // --- Dame des concours ---
    case S.onAir: return res(s.contest.good >= GIFT_THRESHOLD || s.contest.other >= GIFT_THRESHOLD ? 1 : 0)
    case S.blockGiven: return res(s.contest.given ? 1 : 0)
    case S.contestBuffer: buffers[0] = lady.mon; buffers[1] = lady.quality; return 0
    case S.blockCase: {
      res(NO_BLOCK)
      const b = await d.pickBlock()
      if (!b) return NO_BLOCK
      const flavor = b.flavors[CONTEST_FLAVOR[s.contest.category]] ?? 0
      if (flavor !== 0) s.contest.good++
      else s.contest.other++
      vars[0x8004] = flavor !== 0 ? 1 : 0
      return res(0)
    }
    case S.setGiven: s.contest.given = true; return 0
    case S.monSpecies: vars[0x8005] = lady.species; return 0
    case S.category: return res(s.contest.category)
    case S.contestShow: return 0
    default: return 0
  }
}

// Concours (Émeraude) : moteur d'un concours complet. Pur : le hasard est injecté (`rnd`, nombre dans [0, 1)).
//
// Utilisation par l'écran :
//   const c = newContest(data, { category, rank, player, gameCleared }, rnd)   // c.events = [intro]
//   tant que !isOver(c) : playRound(c, indiceAttaque)   // renvoie les événements (début d'appel, 4 passages, fin d'appel)
//   à la fin : un événement 'final' ; c.finalResult = places et points.
// Pour jouer passage par passage : beginRound(c) -> chooseMoves(c, indice) -> playTurn(c) x 4 (le 4e termine l'appel).
import type { Rng } from './catch'
import type { Contest, ContestEvent, ContestMon, HeartReason } from './contestState'
import { emit, emptyHistory, newStatus, rndInt } from './contestState'
import { CONTESTANT_COUNT, EXCITEMENT, NO_STRING, NUM_APPEALS, moveOf, type ContestCategory, type ContestData } from './contestTypes'
import { EFFECTS } from './contestEffects'
import { areMovesCombo, turnDisabled } from './contestJam'
import { chooseAiMove } from './contestAi'
import { applyScarf, finalStandings, introPoints, rankContestants, sortContestants, applyNextTurnOrder } from './contestJudge'

export interface PlayerEntry {
  species: number // numéro national
  nickname: string
  trainer: string
  moves: number[] // numéros d'attaque ROM (4, 0 = vide)
  cool: number
  beauty: number
  cute: number
  smart: number
  tough: number
  sheen: number
  scarf?: number | null // foulard tenu : catégorie 0-4 (+20 à la condition), sinon rien
}

export interface ContestSetup {
  category: ContestCategory
  rank: number // 0 normal, 1 super, 2 hyper, 3 maître
  player: PlayerEntry
  gameCleared?: boolean // jeu fini : adversaires de l'après-jeu autorisés
  opponents?: number[] // 3 adversaires imposés (indices dans data.opponents) ; sinon tirés au hasard
}

export const isOver = (c: Contest): boolean => c.phase === 'ended'

// Les adversaires possibles : bon rang, bonne catégorie, filtre de l'après-jeu
export function opponentPool(data: ContestData, category: number, rank: number, gameCleared: boolean): number[] {
  const out: number[] = []
  data.opponents.forEach((o, i) => {
    if (o.rank !== rank || !o.pools[category]) return
    if (gameCleared ? o.postgame === 1 : o.postgame === 2) return
    out.push(i)
  })
  return out
}

const monFromOpponent = (data: ContestData, index: number): ContestMon => {
  const o = data.opponents[index]
  return { species: o.species, nickname: o.nickname, trainer: o.trainer, gfx: o.gfx, aiFlags: o.aiFlags, moves: [...o.moves], cool: o.cool, beauty: o.beauty, cute: o.cute, smart: o.smart, tough: o.tough, sheen: o.sheen, opponentIndex: index }
}

export function newContest(data: ContestData, setup: ContestSetup, rnd: Rng): Contest {
  const c = { rnd } as Contest
  const chosen = setup.opponents ? [...setup.opponents] : []
  if (!setup.opponents) {
    const pool = opponentPool(data, setup.category, setup.rank, !!setup.gameCleared)
    for (let i = 0; i < CONTESTANT_COUNT - 1 && pool.length > 0; i++) chosen.push(pool.splice(rndInt(c, pool.length), 1)[0])
  }
  const p = setup.player
  const cond = applyScarf(p, setup.player.scarf ?? null)
  const player: ContestMon = { species: p.species, nickname: p.nickname, trainer: p.trainer, gfx: -1, aiFlags: 0, moves: [...p.moves], ...cond, sheen: p.sheen, opponentIndex: -1 }
  Object.assign(c, {
    data, category: setup.category, rank: setup.rank, mons: [...chosen.map((i) => monFromOpponent(data, i)), player], player: CONTESTANT_COUNT - 1,
    status: Array.from({ length: CONTESTANT_COUNT }, newStatus), appealNumber: 0, turnNumber: 0, applause: 0, order: [0, 1, 2, 3], moveHistory: emptyHistory(),
    excitementHistory: emptyHistory(), excitement: { moveExcitement: 0, frozen: false, freezer: 0, appealBonus: 0 },
    results: { jam: 0, jam2: 0, jamQueue: [], unnerved: [0, 0, 0, 0], contestant: 0 }, appealTotals: [0, 0, 0, 0], phase: 'moves', events: [], finalResult: null
  })
  c.round1 = c.mons.map((m) => introPoints(m, setup.category))
  sortContestants(c, false)
  applyNextTurnOrder(c) // sans demande particulière : l'ordre est conservé
  emit(c, { t: 'intro', points: [...c.round1], order: [...c.order] })
  return c
}

// Début d'un appel (les attaques ne sont pas encore choisies)
export function beginRound(c: Contest): ContestEvent {
  const e: ContestEvent = { t: 'roundStart', appeal: c.appealNumber, order: [...c.order], playerCanAppeal: !turnDisabled(c, c.player) }
  emit(c, e)
  return e
}

// Choix des attaques : l'indice (0-3) du joueur, l'IA pour les autres. Les concurrents qui ne peuvent pas appeler n'ont aucune attaque.
export function chooseMoves(c: Contest, playerMoveIndex: number): void {
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    if (turnDisabled(c, i)) c.status[i].currMove = 0
    else if (i === c.player) c.status[i].currMove = c.mons[i].moves[playerMoveIndex] ?? 0
    else c.status[i].currMove = c.mons[i].moves[chooseAiMove(c, i)]
  }
  c.turnNumber = 0
  c.phase = 'turns'
}

const moveExcitement = (c: Contest, move: number): number => EXCITEMENT[c.category][moveOf(c.data, move).category]

// Effet de l'attaque choisie par `who` : points, brouillages, combo, répétition, public
function calculateImpact(c: Contest, who: number): void {
  const s = c.status[who]
  s.appeal = 0
  s.baseAppeal = 0
  if (turnDisabled(c, who)) return
  const mv = moveOf(c.data, s.currMove)
  s.moveCategory = mv.category
  if (s.currMove === s.prevMove && s.currMove !== 0) {
    s.repeatedMove = true
    s.moveRepeatCount = (s.moveRepeatCount + 1) & 7
  } else s.moveRepeatCount = 0
  const eff = c.data.effects[mv.effect]
  s.baseAppeal = eff.appeal
  s.appeal = eff.appeal
  c.results.jam = eff.jam
  c.results.jam2 = eff.jam
  c.results.contestant = who
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    c.status[i].jam = 0
    c.results.unnerved[i] = 0
  }
  if (s.hasJudgesAttention && !areMovesCombo(c, s.prevMove, s.currMove)) s.hasJudgesAttention = false
  EFFECTS[mv.effect](c)
  s.appeal += s.conditionMod === 1 ? s.condition - 10 : s.appealTripleCondition ? s.condition * 3 : s.condition
  s.completedCombo = 0
  s.usedComboMove = false
  if (!s.repeatedMove && !s.nervous) {
    if (areMovesCombo(c, s.prevMove, s.currMove) && s.hasJudgesAttention) {
      s.completedCombo = 1
      s.usedComboMove = true
      s.hasJudgesAttention = false
      s.comboAppealBonus = s.baseAppeal * s.completedCombo
      s.completedComboFlag = true
    } else if (mv.starter !== 0) {
      s.hasJudgesAttention = true
      s.usedComboMove = true
    } else s.hasJudgesAttention = false
  }
  if (s.repeatedMove) s.repeatJam = (s.moveRepeatCount + 1) * 10
  if (s.nervous) {
    s.hasJudgesAttention = false
    s.appeal = 0
    s.baseAppeal = 0
  }
  const ex = c.excitement
  ex.moveExcitement = s.overrideCategoryExcitementMod ? 1 : moveExcitement(c, s.currMove)
  ex.appealBonus = ex.moveExcitement > 0 ? (c.applause + ex.moveExcitement > 4 ? 60 : 10) : 0
  const target = rndInt(c, CONTESTANT_COUNT - 1)
  void target // cible de l'animation (Métamorph, Copie) : tirée comme dans le jeu, non utilisée par les règles
}

const msg = (c: Contest, who: number, id: number, user: number): void =>
  emit(c, { t: 'message', contestant: who, id, move: c.status[who].currMove, mood: moveOf(c.data, c.status[user].currMove).category })
const hearts = (c: Contest, who: number, from: number, delta: number, reason: HeartReason): void => emit(c, { t: 'hearts', contestant: who, from, delta, reason })
const statusEvent = (c: Contest, who: number): void => {
  const s = c.status[who]
  emit(c, { t: 'status', contestant: who, nervous: s.nervous, attention: s.hasJudgesAttention, skipsNext: s.numTurnsSkipped !== 0 || s.turnSkipped })
}
function conditionEvent(c: Contest, who: number): void {
  const s = c.status[who]
  if (s.conditionMod === 0) return
  if (s.conditionMod === 1 && who === c.results.contestant) emit(c, { t: 'judge', symbol: 'star' })
  emit(c, { t: 'condition', contestant: who, change: s.conditionMod === 1 ? 'gain' : 'lose', stars: Math.trunc(s.condition / 10) })
  s.conditionMod = 0
}

// Un passage : renvoie ses événements (et termine l'appel au 4e)
export function playTurn(c: Contest): ContestEvent[] {
  const start = c.events.length
  const turn = c.turnNumber
  const who = c.order.findIndex((t) => t === turn)
  const s = c.status[who]
  emit(c, { t: 'turnStart', contestant: who, turn })
  calculateImpact(c, who)
  if (turnDisabled(c, who)) emit(c, { t: 'skipTurn', contestant: who })
  else if (s.nervous) {
    s.hasJudgesAttention = false
    emit(c, { t: 'tooNervous', contestant: who, move: s.currMove })
  } else {
    emit(c, { t: 'move', contestant: who, move: s.currMove, category: s.moveCategory })
    // phrases d'effet de l'attaquant, puis celles des autres dans l'ordre de passage (avec leurs pertes de points et d'étoiles)
    for (;;) {
      if (s.effectStringId !== NO_STRING) {
        msg(c, who, s.effectStringId, who)
        s.effectStringId = NO_STRING
      } else if (s.effectStringId2 !== NO_STRING && !c.status.some((o, i) => i !== who && o.effectStringId !== NO_STRING)) {
        msg(c, who, s.effectStringId2, who)
        s.effectStringId2 = NO_STRING
      } else break
    }
    const mod = s.turnOrderModAction
    if (mod === 1 || mod === 2 || mod === 3) emit(c, { t: 'judge', symbol: mod === 1 ? 'first' : mod === 2 ? 'last' : 'scramble' })
    hearts(c, who, 0, s.appeal, 'appeal')
    conditionEvent(c, who)
    statusEvent(c, who)
    for (let pos = 0; pos < CONTESTANT_COUNT; pos++) {
      const j = c.order.findIndex((t) => t === pos)
      if (j === who || c.status[j].effectStringId === NO_STRING) continue
      const o = c.status[j]
      msg(c, j, o.effectStringId, who)
      o.effectStringId = NO_STRING
      if (o.jam !== 0) hearts(c, j, o.appeal + o.jam, -o.jam, 'jam')
      conditionEvent(c, j)
      statusEvent(c, j)
      o.judgesAttentionWasRemoved = false
    }
    if (s.numTurnsSkipped !== 0 || s.turnSkipped) emit(c, { t: 'cantNext', contestant: who })
    if (s.usedComboMove) {
      if (s.completedCombo) emit(c, { t: 'judge', symbol: 'comboDone' })
      else emit(c, { t: 'judge', symbol: 'combo' })
      emit(c, { t: 'combo', contestant: who, phase: s.completedCombo ? 'done' : 'start', bonus: s.comboAppealBonus })
      if (!s.hasJudgesAttention) {
        hearts(c, who, s.appeal, s.comboAppealBonus, 'combo')
        s.appeal += s.comboAppealBonus
      }
    }
    if (s.repeatedMove) {
      emit(c, { t: 'judge', symbol: 'repeat' })
      emit(c, { t: 'repeat', contestant: who, jam: s.repeatJam })
      hearts(c, who, s.appeal, -s.repeatJam, 'repeat')
      s.appeal -= s.repeatJam
    }
    crowd(c, who)
  }
  if (c.applause > 4) c.applause = 0
  if (++c.turnNumber === CONTESTANT_COUNT) endRound(c)
  return c.events.slice(start)
}

// Réaction du public après l'appel
function crowd(c: Contest, who: number): void {
  const ex = c.excitement
  const s = c.status[who]
  if (ex.frozen && who !== ex.freezer) {
    emit(c, { t: 'crowd', contestant: who, change: 0, level: c.applause, bonus: 0, kind: 'watching' })
    return
  }
  let r = ex.moveExcitement
  if (r > 0 && s.repeatedMove) r = 0
  c.applause = Math.max(0, c.applause + r)
  if (r === 0) {
    emit(c, { t: 'crowd', contestant: who, change: 0, level: c.applause, bonus: 0, kind: 'none' })
  } else if (r < 0) emit(c, { t: 'crowd', contestant: who, change: r, level: c.applause, bonus: 0, kind: 'down' })
  else {
    emit(c, { t: 'crowd', contestant: who, change: r, level: c.applause, bonus: ex.appealBonus, kind: 'up' })
    hearts(c, who, s.appeal, ex.appealBonus, 'crowd')
    s.appeal += ex.appealBonus
  }
}

// Fin d'un appel : classement, ordre suivant, puis remise à zéro pour l'appel d'après (ou jugement final après le 5e)
function endRound(c: Contest): void {
  rankContestants(c)
  emit(c, { t: 'roundEnd', appeal: c.appealNumber, points: c.status.map((s) => s.pointTotal), ranking: c.status.map((s) => s.ranking), attention: c.status.map((s) => s.attentionLevel), nextOrder: [...c.order] })
  for (const s of c.status) {
    s.appeal = 0
    s.baseAppeal = 0
    s.jamSafetyCount = 0
    if (s.numTurnsSkipped > 0) s.numTurnsSkipped--
    s.jam = 0
    s.resistant = false
    s.jamReduction = 0
    s.immune = false
    s.moreEasilyStartled = false
    s.usedRepeatableMove = false
    s.nervous = false
    s.effectStringId = NO_STRING
    s.effectStringId2 = NO_STRING
    s.conditionMod = 0
    s.repeatedPrevMove = s.repeatedMove
    s.repeatedMove = false
    s.turnOrderModAction = 0
    s.appealTripleCondition = false
    if (s.turnSkipped) {
      s.numTurnsSkipped = 1
      s.turnSkipped = false
    }
    if (s.exploded) {
      s.noMoreTurns = true
      s.exploded = false
    }
    s.overrideCategoryExcitementMod = false
  }
  c.status.forEach((s, i) => {
    s.prevMove = s.currMove
    c.moveHistory[c.appealNumber][i] = s.currMove
    c.excitementHistory[c.appealNumber][i] = moveExcitement(c, s.currMove)
    s.currMove = 0
  })
  c.excitement.frozen = false
  if (++c.appealNumber === NUM_APPEALS) {
    c.appealTotals = c.status.map((s) => s.pointTotal)
    c.finalResult = finalStandings(c)
    emit(c, { t: 'final', round1: [...c.round1], round2: c.finalResult.round2, total: c.finalResult.total, placing: c.finalResult.placing })
    c.phase = 'ended'
  } else c.phase = 'moves'
}

// Un appel entier (début, choix, 4 passages, fin) : tous les événements, dans l'ordre
export function playRound(c: Contest, playerMoveIndex: number): ContestEvent[] {
  const start = c.events.length
  beginRound(c)
  chooseMoves(c, playerMoveIndex)
  for (let i = 0; i < CONTESTANT_COUNT; i++) playTurn(c)
  return c.events.slice(start)
}

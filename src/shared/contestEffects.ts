// Concours : les 48 effets des attaques (appel, brouillage, ordre de passage, état). Comportement du jeu, écrit de zéro.
import type { Contest } from './contestState'
import { rndInt } from './contestState'
import { CONTESTANT_COUNT, ES, NONE, LAST_APPEAL, moveOf } from './contestTypes'
import { before, canUnnerve, jamOne, jamQueue, makeNervous, me, other, roundTowardsZero, roundUp, setStr, setStr2, turnDisabled, turnOf } from './contestJam'

function startleFront(c: Contest): void {
  let hit = false
  if (turnOf(c, me(c)) !== 0) {
    c.results.jamQueue = [other(c, turnOf(c, me(c)) - 1)]
    hit = jamQueue(c)
  }
  if (!hit) setStr2(c, me(c), ES.MESSED_UP)
  setStr(c, me(c), ES.ATTEMPT_STARTLE)
}
function startlePrevs(c: Contest): void {
  let hit = false
  if (turnOf(c, me(c)) !== 0) {
    c.results.jamQueue = [0, 1, 2, 3].filter((i) => before(c, i))
    hit = jamQueue(c)
  }
  if (!hit) setStr2(c, me(c), ES.MESSED_UP)
  setStr(c, me(c), ES.ATTEMPT_STARTLE)
}
// Brouille chaque concurrent passé avec un brouillage qui dépend de lui (le message d'échec revient à l'inverse du nombre touché)
function jamEachBefore(c: Contest, jamFor: (i: number) => number, finish: (n: number) => void): void {
  let n = 0
  if (turnOf(c, me(c)) !== 0) for (let i = 0; i < CONTESTANT_COUNT; i++) if (before(c, i) && jamOne(c, i, jamFor(i))) n++
  finish(n)
}
const attemptStartle = (c: Contest) => (n: number): void => {
  setStr(c, me(c), ES.ATTEMPT_STARTLE)
  if (n === 0) setStr2(c, me(c), ES.MESSED_UP)
}
function jamByCategory(c: Contest, cat: number): void {
  jamEachBefore(c, (i) => (moveOf(c.data, c.status[i].currMove).category === cat ? 40 : 10), (n) => {
    if (n === 0) setStr2(c, me(c), ES.MESSED_UP)
  })
}
function nervousAll(c: Contest): void {
  const ids: number[] = []
  for (let i = 0; i < CONTESTANT_COUNT; i++) if (turnOf(c, me(c)) < turnOf(c, i) && !c.status[i].nervous && !turnDisabled(c, i)) ids.push(i)
  const odds = ids.length === 1 ? [60] : ids.length === 2 ? [30, 30] : ids.length === 3 ? [20, 20, 20] : [0]
  const oddsMod = c.status.map((s) => {
    const m = s.hasJudgesAttention && !s.repeatedMove && !s.nervous ? (moveOf(c.data, s.prevMove).starter !== 0 && c.data.starterLookup[moveOf(c.data, s.prevMove).starter] ? 10 : 0) : 0
    return m - Math.floor(s.condition / 10) * 10
  })
  let n = 0
  if (odds[0] !== 0) {
    ids.forEach((who, k) => {
      let unaffected = true
      if (rndInt(c, 100) < odds[k] + oddsMod[who] && canUnnerve(c, who)) {
        makeNervous(c, who)
        setStr(c, who, ES.NERVOUS)
        n++
        unaffected = false
      }
      if (unaffected) {
        setStr(c, who, ES.UNAFFECTED)
        n++
      }
      c.results.unnerved[who] = 1
    })
  }
  setStr(c, me(c), ES.UNNERVE_WAITING)
  if (n === 0) setStr2(c, me(c), ES.MESSED_UP)
}

function nextOrder(c: Contest, mode: 'earlier' | 'later'): void {
  if (c.appealNumber === LAST_APPEAL) return
  const m = me(c)
  const t = c.status.map((s) => s.nextTurnOrder)
  t[m] = NONE
  const step = mode === 'earlier' ? 1 : -1
  for (let i = mode === 'earlier' ? 0 : CONTESTANT_COUNT - 1; i >= 0 && i < CONTESTANT_COUNT; i += step) {
    let j = 0
    for (; j < CONTESTANT_COUNT; j++) {
      if (j !== m && i === t[j] && t[j] === c.status[j].nextTurnOrder) {
        t[j] += step
        break
      }
    }
    if (j === CONTESTANT_COUNT) break
  }
  t[m] = mode === 'earlier' ? 0 : CONTESTANT_COUNT - 1
  c.status[m].turnOrderMod = 1
  c.status.forEach((s, i) => void (s.nextTurnOrder = t[i]))
  c.status[m].turnOrderModAction = mode === 'earlier' ? 1 : 2
  setStr(c, m, mode === 'earlier' ? ES.MOVE_UP_LINE : ES.MOVE_BACK_LINE)
}

function scramble(c: Contest): void {
  if (c.appealNumber === LAST_APPEAL) return
  const t = c.status.map((s) => s.nextTurnOrder)
  const free = [0, 1, 2, 3]
  for (let i = 0; i < CONTESTANT_COUNT; i++) {
    const k = rndInt(c, CONTESTANT_COUNT - i)
    t[free.splice(k, 1)[0]] = i
  }
  c.status.forEach((s, i) => {
    s.nextTurnOrder = t[i]
    s.turnOrderMod = 2
  })
  c.status[me(c)].turnOrderModAction = 3
  setStr(c, me(c), ES.SCRAMBLE_ORDER)
}

const prevOf = (c: Contest): number => (turnOf(c, me(c)) === 0 ? -1 : other(c, turnOf(c, me(c)) - 1))
const bonusDouble = (c: Contest): void => void (c.status[me(c)].appeal += 2 * c.data.effects[moveOf(c.data, c.status[me(c)].currMove).effect].appeal)
const timing = (c: Contest, appeal: number, id: number): void => {
  c.status[me(c)].appeal = appeal
  setStr(c, me(c), id)
}

// Index = numéro d'effet de la ROM (0 à 47)
export const EFFECTS: ((c: Contest) => void)[] = [
  () => {}, // 0 très attrayant
  (c) => { c.status[me(c)].moreEasilyStartled = true; setStr(c, me(c), ES.MORE_CONSCIOUS) },
  (c) => { c.status[me(c)].exploded = true; setStr(c, me(c), ES.NO_APPEAL) },
  (c) => { const s = c.status[me(c)]; s.usedRepeatableMove = true; s.repeatedMove = false; s.moveRepeatCount = 0 },
  (c) => { c.status[me(c)].jamSafetyCount = 1; setStr(c, me(c), ES.SETTLE_DOWN) },
  (c) => { c.status[me(c)].immune = true; setStr(c, me(c), ES.OBLIVIOUS) },
  (c) => { c.status[me(c)].jamReduction = 20; setStr(c, me(c), ES.LESS_AWARE) },
  (c) => { c.status[me(c)].resistant = true; setStr(c, me(c), ES.STOPPED_CARING) },
  startleFront, startlePrevs, startleFront, startlePrevs, startleFront, startlePrevs, // 8 à 13 (le brouillage vient du tableau des effets)
  (c) => { const r = rndInt(c, 10); c.results.jam = r < 2 ? 20 : r < 8 ? 40 : 60; startleFront(c) }, // 14
  (c) => { // 15
    jamEachBefore(c, () => {
      const r = rndInt(c, 10)
      return r === 0 ? 0 : r <= 2 ? 10 : r <= 4 ? 20 : r <= 6 ? 30 : r <= 8 ? 40 : 60
    }, attemptStartle(c))
  },
  (c) => { // 16 détourne l'attention du juge
    let hit = false
    if (turnOf(c, me(c)) !== 0) {
      for (let i = 0; i < CONTESTANT_COUNT; i++) {
        if (before(c, i) && c.status[i].hasJudgesAttention && canUnnerve(c, i)) {
          c.status[i].hasJudgesAttention = false
          c.status[i].judgesAttentionWasRemoved = true
          setStr(c, i, ES.JUDGE_LOOK_AWAY)
          hit = true
        }
      }
    }
    setStr(c, me(c), ES.DAZZLE_TRY)
    if (!hit) setStr2(c, me(c), ES.MESSED_UP)
  },
  (c) => jamEachBefore(c, (i) => (c.status[i].hasJudgesAttention ? 50 : 10), attemptStartle(c)), // 17
  (c) => { c.status[me(c)].turnSkipped = true; startlePrevs(c); setStr(c, me(c), ES.ATTEMPT_STARTLE) }, // 18
  (c) => { jamByCategory(c, moveOf(c.data, c.status[me(c)].currMove).category); setStr(c, me(c), ES.ATTEMPT_STARTLE) }, // 19
  (c) => { jamByCategory(c, 0); setStr(c, me(c), ES.ATTEMPT_STARTLE) },
  (c) => { jamByCategory(c, 1); setStr(c, me(c), ES.ATTEMPT_STARTLE) },
  (c) => { jamByCategory(c, 2); setStr(c, me(c), ES.ATTEMPT_STARTLE) },
  (c) => { jamByCategory(c, 3); setStr(c, me(c), ES.ATTEMPT_STARTLE) },
  (c) => { jamByCategory(c, 4); setStr(c, me(c), ES.ATTEMPT_STARTLE) }, // 24
  (c) => { // 25 rend nerveux le suivant
    let hit = false
    if (turnOf(c, me(c)) !== 3) {
      const i = other(c, turnOf(c, me(c)) + 1)
      if (i >= 0) {
        if (canUnnerve(c, i)) {
          makeNervous(c, i)
          setStr(c, i, ES.NERVOUS)
        } else setStr(c, i, ES.UNAFFECTED)
        hit = true
      }
    }
    setStr(c, me(c), ES.UNNERVE_TRY)
    if (!hit) setStr2(c, me(c), ES.MESSED_UP)
  },
  nervousAll, // 26
  (c) => { // 27 fait perdre l'état
    let n = 0
    for (let i = 0; i < CONTESTANT_COUNT; i++) {
      if (before(c, i) && c.status[i].condition > 0 && canUnnerve(c, i)) {
        c.status[i].condition = 0
        c.status[i].conditionMod = 2
        setStr(c, i, ES.REGAINED_FORM)
        n++
      }
    }
    setStr(c, me(c), ES.TAUNT_WELL)
    if (n === 0) setStr2(c, me(c), ES.IGNORED)
  },
  (c) => { // 28
    let n = 0
    for (let i = 0; i < CONTESTANT_COUNT; i++) if (before(c, i) && jamOne(c, i, c.status[i].condition > 0 ? 40 : 10)) n++
    setStr(c, me(c), ES.JAM_WELL)
    if (n === 0) setStr2(c, me(c), ES.IGNORED)
  },
  (c) => { if (c.order[me(c)] === 0) { bonusDouble(c); setStr(c, me(c), ES.HUSTLE_STANDOUT) } }, // 29
  (c) => { if (c.order[me(c)] === 3) { bonusDouble(c); setStr(c, me(c), ES.WORK_HARD_UNNOTICED) } }, // 30
  (c) => { // 31
    let sum = 0
    for (let i = 0; i < CONTESTANT_COUNT; i++) if (before(c, i)) sum += c.status[i].appeal
    sum = Math.max(0, sum)
    const s = c.status[me(c)]
    if (turnOf(c, me(c)) === 0 || sum === 0) setStr(c, me(c), ES.APPEAL_NOT_WELL)
    else {
      s.appeal += Math.trunc(sum / 2)
      setStr(c, me(c), ES.WORK_BEFORE)
    }
    s.appeal = roundTowardsZero(s.appeal)
  },
  (c) => { // 32
    const p = prevOf(c)
    const appeal = p >= 0 ? c.status[p].appeal : 0
    if (p < 0 || appeal <= 0) setStr(c, me(c), ES.APPEAL_NOT_WELL2)
    else {
      c.status[me(c)].appeal += appeal
      setStr(c, me(c), ES.WORK_PRECEDING)
    }
  },
  (c) => { // 33 mieux plus tard
    const t = turnOf(c, me(c))
    c.status[me(c)].appeal = t === 0 ? 10 : 20 * t
    setStr(c, me(c), [ES.APPEAL_NOT_SHOWN_WELL, ES.APPEAL_SLIGHTLY_WELL, ES.APPEAL_PRETTY_WELL, ES.APPEAL_EXCELLENTLY][Math.min(t, 3)])
  },
  (c) => { // 34 dépend du moment
    const r = rndInt(c, 10)
    if (r < 3) timing(c, 10, ES.APPEAL_NOT_VERY_WELL)
    else if (r < 6) timing(c, 20, ES.APPEAL_SLIGHTLY_WELL2)
    else if (r < 8) timing(c, 40, ES.APPEAL_PRETTY_WELL2)
    else if (r < 9) timing(c, 60, ES.APPEAL_VERY_WELL)
    else timing(c, 80, ES.APPEAL_EXCELLENTLY2)
  },
  (c) => { // 35 mieux si même type que le précédent actif
    let i = turnOf(c, me(c)) - 1
    if (i < 0) return
    let j = other(c, i)
    while (turnDisabled(c, j) || c.status[j].nervous) {
      if (--i < 0) return
      j = other(c, i)
    }
    const mv = moveOf(c.data, c.status[me(c)].currMove)
    if (mv.category === moveOf(c.data, c.status[j].currMove).category) {
      c.status[me(c)].appeal += c.data.effects[mv.effect].appeal * 2
      setStr(c, me(c), ES.SAME_TYPE_GOOD)
    }
  },
  (c) => { // 36 mieux si type différent du précédent
    const p = prevOf(c)
    if (p < 0) return
    const mv = moveOf(c.data, c.status[me(c)].currMove)
    if (mv.category !== moveOf(c.data, c.status[p].currMove).category) {
      c.status[me(c)].appeal += c.data.effects[mv.effect].appeal * 2
      setStr(c, me(c), ES.DIFF_TYPE_GOOD)
    }
  },
  (c) => { // 37 dépend de l'appel précédent
    const p = prevOf(c)
    if (p < 0) return
    const s = c.status[me(c)]
    if (s.appeal > c.status[p].appeal) {
      s.appeal *= 2
      setStr(c, me(c), ES.STOOD_OUT_AS_MUCH)
    } else if (s.appeal < c.status[p].appeal) {
      s.appeal = 0
      setStr(c, me(c), ES.NOT_AS_WELL)
    }
  },
  (c) => { // 38 améliore l'état
    const s = c.status[me(c)]
    if (s.condition < 30) {
      s.condition += 10
      s.conditionMod = 1
      setStr(c, me(c), ES.CONDITION_ROSE)
    } else setStr(c, me(c), ES.NO_CONDITION_IMPROVE)
  },
  (c) => { c.status[me(c)].appealTripleCondition = true; setStr(c, me(c), c.status[me(c)].condition !== 0 ? ES.HOT_STATUS : ES.BAD_CONDITION_WEAK) }, // 39
  (c) => nextOrder(c, 'earlier'), // 40
  (c) => nextOrder(c, 'later'), // 41
  () => {}, // 42 (sans effet dans le jeu)
  scramble, // 43
  (c) => { if (moveOf(c.data, c.status[me(c)].currMove).category !== c.category) c.status[me(c)].overrideCategoryExcitementMod = true }, // 44
  (c) => { // 45
    let n = 0
    for (let i = 0; i < CONTESTANT_COUNT; i++) {
      if (!before(c, i)) continue
      const a = c.status[i].appeal
      if (jamOne(c, i, a > 0 ? roundUp(Math.trunc(a / 2)) : 10)) n++
    }
    if (n === 0) setStr2(c, me(c), ES.MESSED_UP)
    setStr(c, me(c), ES.ATTEMPT_STARTLE)
  },
  (c) => { // 46 mieux quand le public est excité
    const l = c.applause
    const t: [number, number][] = [[10, ES.APPEAL_NOT_VERY_WELL], [20, ES.APPEAL_SLIGHTLY_WELL2], [30, ES.APPEAL_PRETTY_WELL2], [50, ES.APPEAL_VERY_WELL], [60, ES.APPEAL_EXCELLENTLY2]]
    const [a, id] = t[Math.min(Math.max(l, 0), 4)]
    timing(c, a, id)
  },
  (c) => { if (!c.excitement.frozen) { c.excitement.frozen = true; c.excitement.freezer = me(c); setStr(c, me(c), ES.ATTRACTED_ATTENTION) } } // 47
]

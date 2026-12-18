// Concours : outils des effets (combos, brouillage, protections, arrondis).
import type { Contest } from './contestState'
import { CONTESTANT_COUNT, ES, moveOf } from './contestTypes'

// Deux attaques font-elles un combo (la 1re lance, la 2e termine) ?
export function areMovesCombo(c: Pick<Contest, 'data'>, last: number, next: number): boolean {
  const starter = moveOf(c.data, last).starter
  if (starter === 0) return false
  return moveOf(c.data, next).combos.includes(starter) && !!c.data.starterLookup[starter]
}

export const setStr = (c: Contest, who: number, id: number): void => void (c.status[who].effectStringId = id)
export const setStr2 = (c: Contest, who: number, id: number): void => void (c.status[who].effectStringId2 = id)

export function setStartledString(c: Contest, who: number, jam: number): void {
  if (jam >= 60) setStr(c, who, ES.TRIPPED_OVER)
  else if (jam >= 40) setStr(c, who, ES.LEAPT_UP)
  else if (jam >= 30) setStr(c, who, ES.UTTER_CRY)
  else if (jam >= 20) setStr(c, who, ES.TURNED_BACK)
  else if (jam >= 10) setStr(c, who, ES.LOOKED_DOWN)
}

export const turnDisabled = (c: Contest, i: number): boolean => c.status[i].numTurnsSkipped !== 0 || c.status[i].noMoreTurns

export function makeNervous(c: Contest, i: number): void {
  c.status[i].nervous = true
  c.status[i].currMove = 0
}

// Peut-on perturber ce concurrent ? (protections : indifférence, une fois, tour déjà perdu)
export function canUnnerve(c: Contest, i: number): boolean {
  const s = c.status[i]
  c.results.unnerved[i] = 1
  if (s.immune) {
    setStr(c, i, ES.AVOID_SEEING)
    return false
  }
  if (s.jamSafetyCount !== 0) {
    s.jamSafetyCount--
    setStr(c, i, ES.AVERT_GAZE)
    return false
  }
  return !s.noMoreTurns && s.numTurnsSkipped === 0
}

// Brouille les concurrents de la file ; vrai si au moins un a perdu des points
export function jamQueue(c: Contest): boolean {
  const r = c.results
  const buf = new Array(CONTESTANT_COUNT).fill(0)
  for (const who of r.jamQueue) {
    if (!canUnnerve(c, who)) continue
    const s = c.status[who]
    r.jam2 = r.jam
    if (s.moreEasilyStartled) r.jam2 *= 2
    if (s.resistant) {
      r.jam2 = 10
      setStr(c, who, ES.LITTLE_DISTRACTED)
    } else {
      r.jam2 -= s.jamReduction
      if (r.jam2 <= 0) {
        r.jam2 = 0
        setStr(c, who, ES.NOT_FAZED)
      } else {
        s.appeal -= r.jam2
        s.jam += r.jam2
        setStartledString(c, who, r.jam2)
        buf[who] = r.jam2
      }
    }
  }
  return buf.some((v) => v !== 0)
}
export const jamOne = (c: Contest, who: number, jam: number): boolean => {
  c.results.jam = jam
  c.results.jamQueue = [who]
  return jamQueue(c)
}

export const me = (c: Contest): number => c.results.contestant
export const turnOf = (c: Contest, i: number): number => c.order[i]
export const before = (c: Contest, i: number): boolean => turnOf(c, me(c)) > turnOf(c, i) // i a appelé avant le lanceur
export const other = (c: Contest, turn: number): number => c.order.findIndex((t) => t === turn)

export const roundTowardsZero = (s: number): number => {
  const a = Math.abs(s) % 10
  return s < 0 ? (a !== 0 ? s - (10 - a) : s) : s - a
}
export const roundUp = (s: number): number => (Math.abs(s) % 10 !== 0 ? s + 10 - (Math.abs(s) % 10) : s)


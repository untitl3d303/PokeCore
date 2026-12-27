// Trial House (commandes 486 à 501) et règlements (431, 432 hors du Métro) -> « u_trial » (shared/unysRunTrial), avec les
// phrases des dresseurs du Métro de Combat, les mots du résultat et les noms d'espèces.
import { unysVar } from '../../../shared/unysFlags'
import { isVar, TABLE, val, type Family, type Flow, type OpContext } from './unysOpKit'

const [REGISTER, CHECK_PARTY, FIRST, LAST] = [431, 432, 486, 501]
const [MESSAGE, RESULTS, NEW_ACTOR] = [491, 500, 105]
const PLAIN_LOOK = 10
const RESULT_TEXTS = [40, 49] // dans les textes du script de la Trial House
const OWN = 0x400
const LINES_PER_TRAINER = 3
export const TRIAL_DONE = [REGISTER, CHECK_PARTY, ...Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i)]
/** Rang du paramètre qui est une variable où répondre. */
const OUT: Record<number, number> = { 431: 1, 432: 1, 489: 2, 490: 1, 495: 0, 496: 0, 497: 0, 498: 0, 501: 0 }

export const unysTrialOps: Family = (c, x): Flow | null => {
  // personnage dont l'apparence est dans une variable (l'adversaire tiré) : toutes les possibles sont préparées
  const actor = c.id === NEW_ACTOR && isVar(c.args[4])
  if (!actor && c.id !== REGISTER && c.id !== CHECK_PARTY && (c.id < FIRST || c.id > LAST)) return null
  const data = x.city.subway()
  if (!data) return 'stop'
  if (actor) {
    const [sx, sz, dir, id, model] = c.args.map(val)
    const looks = [...new Set([PLAIN_LOOK, ...data.looks.values()])].flatMap((m) => [m, x.look(m) ?? m])
    x.push(['u_trial', c.id, 0, 0, 0, id, model, sx, sz, dir, ...looks])
    return 'next'
  }
  let lines = 0
  if (c.id === MESSAGE) {
    lines = x.text(data.banks.lines, 0, false, true)
    for (let i = 1; i < data.trainers.length * LINES_PER_TRAINER; i++) x.text(data.banks.lines, i, false, true)
  }
  let texts = 0
  if (c.id === RESULTS) {
    texts = x.text(OWN, RESULT_TEXTS[0])
    for (let i = RESULT_TEXTS[0] + 1; i <= RESULT_TEXTS[1]; i++) x.text(OWN, i)
  }
  const species = c.id === REGISTER || c.id === RESULTS ? x.name(TABLE.species, null) : 0
  const args = c.args.map((v, i) => (i === OUT[c.id] || (c.id === 497 && i === 1) ? (isVar(v) ? unysVar(v) : v) : val(v)))
  x.push(['u_trial', c.id, lines, texts, species, ...args])
  return 'next'
}

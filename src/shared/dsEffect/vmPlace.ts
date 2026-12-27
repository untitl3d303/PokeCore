// Places du combat DS pour la machine d'effets (logique pure, virgule fixe 1 = 4096).
// Positions : 0 joueur / 1 adversaire en simple ; 2 J1, 3 A1, 4 J2, 5 A2 en double ; 8-13 dresseurs.
// Côté = pos & 1 (0 = joueur) ; partenaire = pos ^ 2. Codes des scripts : 0-13 tels quels, puis ci-dessous.
import { dsPlace } from '../dsStage'
import type { V3 } from './vmTween'

export type DsStyle = 0 | 1 | 2 | 3
export const NONE = 0xff
export const CODE = { attacker: 14, attackerPartner: 15, defender: 16, defenderPartner: 17, all: 18, playerSide: 19, enemySide: 20 } as const
// Cible de l'attaque (MOVE_TARGET du jeu)
export const TARGET = {
  selected: 0, userOrAlly: 1, ally: 2, foe: 3, allAdjacent: 4, adjacentFoes: 5, userParty: 6, user: 7, all: 8,
  randomFoe: 9, field: 10, foeSide: 11, userSide: 12, depends: 13
} as const

/** Ce que la machine sait du combat. style : 0 simple, 1 double, 2 triple, 3 rotatif. */
export interface Scene {
  style: DsStyle
  attacker: number
  defender: number // NONE : attaque sans cible unique
  moveTarget: number
  move: number
  isEffect: boolean // effet général (statut, stats...) plutôt qu'attaque
  exists: (pos: number) => boolean
}

const SINGLE: V3[] = [[0x800, 0x666, 0x7000], [0x4cd, 0x666, -0xa000]]
const DOUBLE: V3[] = [[-0x1b00, 0x666, 0x6600], [0x26cd, 0x666, -0xa600], [0x2800, 0x666, 0x7a00], [-0x2333, 0x666, -0xb900]]
const TRAINER: V3[] = [[0x800, 0, 0x7000], [0, 0x666, -0xc000], [0, 0, 0x8800], [0x26cd, 0x666, -0xc000], [0x3585, 0, 0x9000], [-0x2333, 0x666, -0xc000]]
const SCALE_SINGLE = [0x1030, 0x11bf]
const SCALE_DOUBLE = [0x11b8, 0x118e, 0xe6a, 0x1320]
const SCALE_TRAINER = [0x1030, 0x1300, 0xf00, 0x1300, 0xd00, 0x1300]

// Triple et rotatif : places 2-7 (2 + côté + 2 x rang), celles de l'écran de combat (shared/dsStage).
const multi = (pos: number, style: DsStyle): ReturnType<typeof dsPlace> | null =>
  style > 1 && pos >= 2 && pos < 8 ? dsPlace((pos & 1) as 0 | 1, ((pos - 2) >> 1) as 0 | 1 | 2, style === 2 ? 'triple' : 'rotation') : null

/** Place de repos d'une position (copie). */
export function defaultPos(pos: number, style: DsStyle = 1): V3 {
  const m = multi(pos, style)
  if (m) return [Math.round(m.pos[0] * 4096), Math.round(m.pos[1] * 4096), Math.round(m.pos[2] * 4096)]
  const src = pos < 2 ? SINGLE[pos] : pos < 6 ? DOUBLE[pos - 2] : pos >= 8 && pos < 14 ? TRAINER[pos - 8] : SINGLE[pos & 1]
  return [...src]
}

/** Échelle de repos (vue en profondeur) d'une position. */
export const defaultScale = (pos: number): number =>
  pos < 2 ? SCALE_SINGLE[pos] : pos < 6 ? SCALE_DOUBLE[pos - 2] : pos >= 8 && pos < 14 ? SCALE_TRAINER[pos - 8] : 0x1000

const range = (s: Scene, from: number, to: number, step: number, skip = NONE): number[] => {
  const out: number[] = []
  for (let p = from; p <= to; p += step) if (p !== skip && s.exists(p)) out.push(p)
  return out
}

// Défenseurs quand aucun n'est désigné (GetTargetPositions / GetDefenderPositions, cas simple et double).
function noDefender(s: Scene): number[] {
  const t = s.moveTarget
  if (s.style === 0) {
    if (t === TARGET.all || t === TARGET.field) return s.exists(s.attacker ^ 1) ? [s.attacker, s.attacker ^ 1] : [s.attacker]
    return s.exists(s.attacker ^ 1) ? [s.attacker ^ 1] : []
  }
  switch (t) {
    case TARGET.allAdjacent:
      return range(s, 2, 7, 1, s.attacker)
    case TARGET.adjacentFoes:
    case TARGET.user:
    case TARGET.randomFoe:
    case TARGET.depends:
      return range(s, s.attacker & 1 ? 2 : 3, 5, 2)
    case TARGET.foeSide:
      return range(s, s.attacker & 1 ? 2 : 3, 7, 2)
    case TARGET.userParty:
    case TARGET.userSide:
      return range(s, s.attacker & 1 ? 3 : 2, 7, 2)
    case TARGET.all:
    case TARGET.field:
      return range(s, 2, 7, 1)
  }
  return []
}

/** Monstres visés par un code de script (commandes sur les monstres, cris...). */
export function targetPositions(s: Scene, code: number): number[] {
  let out: number[]
  if (code < 14) out = [code]
  else if (code === CODE.attacker) {
    let p = s.attacker
    if (p === NONE) p = [0, 2, 4].find((q) => s.exists(q)) ?? NONE
    out = [p]
  } else if (code === CODE.attackerPartner) out = [s.attacker > 1 && s.attacker !== NONE ? s.attacker ^ 2 : NONE]
  else if (code === CODE.defender) out = s.defender !== NONE ? [s.defender] : noDefender(s)
  else if (code === CODE.defenderPartner) out = [s.defender > 1 && s.defender !== NONE ? s.defender ^ 2 : NONE]
  else if (code === CODE.all) out = range(s, 0, 7, 1)
  else if (code === CODE.playerSide || code === CODE.enemySide) out = range(s, code === CODE.playerSide ? 0 : 1, 7, 2)
  else out = []
  if (!out.length) return out
  // le jeu ne vérifie que le premier : absent -> plus rien
  if (out[0] !== NONE && out[0] < 8 && !s.exists(out[0])) return []
  return out.filter((p) => p !== NONE)
}

/** Une seule position pour un code (émetteurs, dresseurs, fonds). */
export function targetPosition(s: Scene, code: number): number {
  if (code < 14) return code
  if (code === CODE.attacker) {
    if (s.attacker !== NONE) return s.attacker
    return [2, 4, 6].find((q) => s.exists(q)) ?? 0
  }
  if (code === CODE.attackerPartner) return s.attacker > 1 && s.attacker !== NONE ? s.attacker ^ 2 : NONE
  if (code === CODE.defender) {
    if (s.defender !== NONE) return s.defender
    if (s.attacker & 1) return [2, 4, 6].find((q) => s.exists(q)) ?? 0
    return [3, 5, 7].find((q) => s.exists(q)) ?? 1
  }
  if (code === CODE.defenderPartner) return s.defender > 1 && s.defender !== NONE ? s.defender ^ 2 : NONE
  return NONE
}

/** Défenseurs pour les émetteurs : en double, une attaque de zone vise le centre du côté (place 0 ou 1 du simple). */
export function defenderPositions(s: Scene, hidden: (pos: number) => boolean): number[] {
  if (s.defender !== NONE) return [s.defender]
  if (s.style === 0) return noDefender(s)
  switch (s.moveTarget) {
    case TARGET.adjacentFoes:
    case TARGET.user:
    case TARGET.randomFoe:
    case TARGET.depends:
    case TARGET.foeSide:
      return [s.attacker & 1 ? 0 : 1]
  }
  return noDefender(s).filter((p) => !hidden(p))
}

/** Place visée par un émetteur « défenseur » (GetDefenderForEmitter). */
export function defenderForEmitter(s: Scene): number {
  if (s.defender !== NONE) return s.defender
  if (s.style === 0 || s.isEffect) return s.attacker ^ 1
  switch (s.moveTarget) {
    case TARGET.allAdjacent:
    case TARGET.adjacentFoes:
    case TARGET.all:
    case TARGET.field:
    case TARGET.foeSide:
      return s.attacker & 1 ? 0 : 1
    case TARGET.userParty:
    case TARGET.userSide:
      return s.attacker & 1 ? 1 : 0
  }
  return s.attacker ^ 1
}

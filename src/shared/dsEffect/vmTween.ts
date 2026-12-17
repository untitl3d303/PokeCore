// Outil de mouvement commun de la machine d'effets DS (logique pure, virgule fixe 1 = 4096) :
// position, taille, rotation, transparence... d'un monstre, secousse de la caméra.
// JUMP = tout de suite ; STEP = pas fixe vers la fin ; SWING = va-et-vient qui revient au départ ;
// SHAKE = pareil, demi-tour une fois sur deux ; SCROLL = comme STEP ici.
export type V3 = [number, number, number]

export const MOVE = { jump: 0, step: 1, swing: 2, shake: 3, scroll: 4 } as const

/** FX_Div : division en virgule fixe, tronquée vers zéro. */
export const fxDiv = (a: number, b: number): number => (b === 0 ? 0 : Math.trunc((a * 4096) / b))
/** FX_Mul : produit arrondi. */
export const fxMul = (a: number, b: number): number => Math.floor((a * b + 0x800) / 4096)

/** Pas pour aller de start à end en frames (virgule fixe) ; jamais nul si les deux diffèrent. */
export function calcStep(start: number, end: number, frames: number): number {
  if (end === start) return 0
  const s = fxDiv(end - start, frames || 4096)
  return s !== 0 ? s : end > start ? 1 : -1
}

/** Avance value[k] d'un pas, borné à end[k] ; done passe à false tant que la fin n'est pas atteinte. */
export function stepTo(value: V3, k: number, step: number, end: number, done: { v: boolean }): void {
  value[k] += step
  if (step < 0 ? value[k] <= end : value[k] >= end) value[k] = end
  else done.v = false
}

export interface Move {
  type: number
  wait: number
  waitReset: number
  stepTime: number
  stepTimeReset: number
  count: number
  start: V3
  end: V3
  step: V3
}

/** Mouvement d'un monstre (StartMoveTask) : mirror = x et z inversés pour le côté adversaire (pos impaire). */
export function newMove(type: number, start: V3, end: V3, frames: number, wait: number, count: number, mirrorSide: boolean): Move {
  const m: Move = {
    type, wait: 0, waitReset: wait, stepTime: frames, stepTimeReset: frames, count: count * 2,
    start: [...start], end: [...end], step: [0, 0, 0]
  }
  if (type === MOVE.step || type === MOVE.scroll) {
    for (let k = 0; k < 3; k++) m.step[k] = calcStep(start[k], end[k], frames * 4096)
  } else if (type === MOVE.swing || type === MOVE.shake) {
    if (type === MOVE.shake) m.count *= 2
    for (let k = 0; k < 3; k++) m.step[k] = fxDiv(end[k], frames * 4096)
    if (mirrorSide) {
      m.step[0] = -m.step[0]
      m.step[2] = -m.step[2]
    }
  }
  return m
}

/** Une image du mouvement (BattleViewEffectTool_Move) ; vrai quand il est fini. */
export function runMove(m: Move, value: V3): boolean {
  const done = { v: true }
  switch (m.type) {
    case MOVE.jump:
      value[0] = m.end[0]
      value[1] = m.end[1]
      value[2] = m.end[2]
      break
    case MOVE.step:
    case MOVE.scroll:
      if (m.wait === 0) {
        m.wait = m.waitReset
        for (let k = 0; k < 3; k++) stepTo(value, k, m.step[k], m.end[k], done)
      } else {
        m.wait--
        done.v = false
      }
      break
    case MOVE.swing:
    case MOVE.shake:
      if (m.wait === 0) {
        m.wait = m.waitReset
        for (let k = 0; k < 3; k++) value[k] += m.step[k]
        if (--m.stepTime === 0) {
          m.count--
          m.stepTime = m.stepTimeReset
          if (m.type === MOVE.swing || m.count & 1) for (let k = 0; k < 3; k++) m.step[k] = -m.step[k]
        }
      } else m.wait--
      if (m.count !== 0) done.v = false
      else {
        value[0] = m.start[0]
        value[1] = m.start[1]
        value[2] = m.start[2]
      }
      break
  }
  return done.v
}

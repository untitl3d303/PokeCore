// Caméra de combat DS pilotée par la machine d'effets (logique pure, virgule fixe 1 = 4096) :
// pose immédiate, glissement à pas fixe (frein possible), rotation autour de la cible, secousse.
import { cosIdx, sinIdx } from './fx'
import { calcStep, fxMul, MOVE, runMove, stepTo, type Move, type V3 } from './vmTween'
import { NONE, TARGET, type DsStyle, type Scene } from './vmPlace'

const fx = (v: number): number => Math.round(v * 4096)
export const CAM_DEFAULT: { pos: V3; target: V3 } = { pos: [fx(6.7), fx(6.7), fx(17.3)], target: [0, fx(2.6), 0] }
const SINGLE: [V3, V3][] = [
  [[0x5ca6, fx(5.95), 0x13cc3], [-0xe8d, fx(1.85), 0x27f6]],
  [[0x6994, fx(6.95), 0x6e79], [-0x19f, fx(2.85), -0xa654]]
]
const DOUBLE: [V3, V3][] = [
  [[fx(2.7), fx(5.2), fx(17.3)], [fx(-4), fx(1.1), 0]],
  [[0x8994, fx(6.95), 0x6e79], [0x219f, fx(2.85), -0xa654]],
  [[fx(6.7), fx(5.2), fx(17.3)], [0, fx(1.1), 0]],
  [[0x4994, fx(6.95), 0x6e79], [-0x219f, fx(2.85), -0xa654]]
]
const WIDE: [V3, V3] = [[fx(8.7), fx(7.7), fx(23.8)], [fx(2), fx(3.6), fx(6.5)]]
const BENCH: [V3, V3] = [[fx(6.7), fx(7.7), fx(30.8)], [0, fx(3.6), fx(13.5)]]
const TRIPLE3: [V3, V3] = [[fx(9.7), fx(6.7), fx(17.3)], [fx(3), fx(2.6), 0]]

// Combats à trois : vue de repos (celle de l'écran de combat) et, en triple, une vue par place (positions 2-7).
const restOf = (style: DsStyle): { pos: V3; target: V3 } =>
  style === 2 ? { pos: WIDE[0], target: WIDE[1] } : style === 3 ? { pos: BENCH[0], target: BENCH[1] } : CAM_DEFAULT
const TRIPLE: [V3, V3][] = [
  [[fx(1.7), fx(6.2), fx(20.3)], [fx(-5), fx(2.1), fx(3)]],
  [[0xb994, fx(6.95), 0x6e79], [0x519f, fx(2.85), -0xa654]],
  [[0x5ca6, fx(5.95), 0x13cc3], [-0xe8d, fx(1.85), 0x27f6]],
  [[0x6994, fx(6.95), 0x6e79], [-0x19f, fx(2.85), -0xa654]],
  [[fx(6.7), fx(6.2), fx(20.3)], [fx(5), fx(2.1), fx(3)]],
  [[0x2994, fx(6.95), 0x6e79], [-0x419f, fx(2.85), -0xa654]]
]

export const PRESET = { default: 8, attacker: 9, attackerAlt: 10, defender: 11, defenderAlt: 12, saved: 13, wide: 14, attackerSlot: 15, defenderSlot: 16, defaultAlt: 17, triple3: 18, bench: 19, wideOrFlat: 20, attackerSide: 21 } as const

/** Résultat d'un préréglage : null = rien à faire. scaleAll : taille de tous les monstres à viser (vue large). */
export interface PresetPose { pos: V3; target: V3; kind: 'wide' | 'default' | 'other' }

/** Préréglage de caméra (CameraMovePreset, cas simple et double). */
export function presetPose(s: Scene, type: number, saved: { pos: V3; target: V3 } | null): PresetPose | null {
  if (type === PRESET.saved && !saved) type = PRESET.default
  switch (type) {
    case PRESET.attackerSlot:
    case PRESET.defenderSlot: {
      if (s.style === 0) return null
      const b = type === PRESET.attackerSlot ? s.attacker : s.defender
      if (s.style > 1) {
        if (b < 2 || b > 7) return null
        type = b
        break
      }
      if (b === 2) type = 2
      else if (b === 3 || b === 5) type = PRESET.default
      else if (b === 4) type = 4
      else return null
      break
    }
    case PRESET.wide:
      if (s.style === 0) return null
      break
    case PRESET.wideOrFlat:
      if (s.style === 0) return null
      type = PRESET.wide
      break
    case PRESET.attackerSide:
      type = s.style === 0 ? s.attacker : s.attacker & 1 ? 1 : PRESET.wide
      break
    case PRESET.defaultAlt:
      type = PRESET.default
      break
    case PRESET.attacker:
    case PRESET.attackerAlt:
      type = s.attacker
      break
    case PRESET.defender:
    case PRESET.defenderAlt:
      type = defenderPreset(s)
      break
  }
  const pose = (p: [V3, V3], kind: PresetPose['kind'] = 'other'): PresetPose => ({ pos: [...p[0]], target: [...p[1]], kind })
  if (type === 0 || type === 1) return pose(SINGLE[type])
  if (s.style === 2 && type >= 2 && type <= 7) return pose(TRIPLE[type - 2])
  if (s.style === 3 && type >= 2 && type <= 7) return type <= 3 ? pose(SINGLE[type - 2]) : pose(BENCH, 'wide')
  if (type >= 2 && type <= 5) return pose(DOUBLE[type - 2])
  if (type === PRESET.saved && saved) return { pos: [...saved.pos], target: [...saved.target], kind: 'other' }
  if (type === PRESET.wide) return pose(WIDE, 'wide')
  if (type === PRESET.bench) return pose(BENCH, 'wide')
  if (type === PRESET.triple3) return pose(TRIPLE3)
  const rest = restOf(s.style)
  return pose([rest.pos, rest.target], 'default')
}

function defenderPreset(s: Scene): number {
  const foe = (s.attacker & 1) ^ 1
  switch (s.moveTarget) {
    case TARGET.selected:
    case TARGET.userOrAlly:
    case TARGET.ally:
    case TARGET.foe:
      return s.defender === NONE ? foe : s.defender
    case TARGET.adjacentFoes:
    case TARGET.user:
    case TARGET.randomFoe:
    case TARGET.depends:
      return s.defender !== NONE ? s.defender : foe
    case TARGET.foeSide:
      return foe
    case TARGET.userParty:
    case TARGET.userSide:
      return s.attacker & 1
    case TARGET.allAdjacent:
    case TARGET.all:
    case TARGET.field:
      return s.style === 0 ? foe : PRESET.wide
  }
  return PRESET.defender // cible inconnue : le jeu garde le numéro tel quel (= caméra par défaut)
}

const atan2Idx = (y: number, x: number): number => Math.round((Math.atan2(y, x) * 0x8000) / Math.PI) & 0xffff

export class VmCamera {
  pos: V3 = [...CAM_DEFAULT.pos]
  target: V3 = [...CAM_DEFAULT.target]
  private goalPos: V3 = [0, 0, 0]
  private goalTarget: V3 = [0, 0, 0]
  private stepPos: V3 = [0, 0, 0]
  private stepTarget: V3 = [0, 0, 0]
  private movePos = false
  private moveTarget = false
  private shakeMove: Move | null = null
  private shakeOff: V3 = [0, 0, 0]
  private wait = 0
  private waitReset = 0
  private brake = 0
  private pitch = 0
  private yaw = 0
  private distance = 0

  constructor() {
    this.angles()
  }

  get moving(): boolean {
    return this.movePos || this.moveTarget || this.shakeMove !== null
  }

  fixed = false // vue toujours au repos (le rythme des mouvements est gardé) : combat sans caméra mobile
  private home = CAM_DEFAULT

  /** Pose la vue de repos du genre de combat (avant toute animation). */
  rest(style: DsStyle): void {
    this.home = restOf(style)
    this.set(this.home.pos, this.home.target)
  }

  /** Œil et cible vus à l'écran (secousse comprise). */
  view(): { eye: V3; target: V3 } {
    if (this.fixed) return { eye: [...this.home.pos], target: [...this.home.target] }
    return this.real()
  }

  private real(): { eye: V3; target: V3 } {
    const o = this.shakeOff
    return { eye: [this.pos[0] + o[0], this.pos[1] + o[1], this.pos[2] + o[2]], target: [this.target[0] + o[0], this.target[1] + o[1], this.target[2] + o[2]] }
  }

  set(pos: V3, target: V3): void {
    this.pos = [...pos]
    this.target = [...target]
    this.angles()
  }

  moveTo(pos: V3, target: V3, frames: number, wait: number, brake: number): void {
    this.brake = brake
    this.wait = this.waitReset = wait
    this.goalPos = [...pos]
    this.goalTarget = [...target]
    for (let k = 0; k < 3; k++) {
      this.stepPos[k] = calcStep(this.pos[k], pos[k], frames * 4096 || 4096)
      this.stepTarget[k] = calcStep(this.target[k], target[k], frames * 4096 || 4096)
    }
    this.movePos = this.moveTarget = true
  }

  /** Position tournée autour de la cible (angles cumulés, comme le jeu). */
  rotated(pitch: number, yaw: number): { pos: V3; target: V3 } {
    this.pitch = (this.pitch + pitch) & 0xffff
    this.yaw = (this.yaw + yaw) & 0xffff
    const cp = cosIdx(this.pitch)
    const d = this.distance
    const p: V3 = [fxMul(fxMul(cosIdx(this.yaw), cp), d), fxMul(sinIdx(this.pitch), d), fxMul(fxMul(sinIdx(this.yaw), cp), d)]
    return { pos: [p[0] + this.target[0], p[1] + this.target[1], p[2] + this.target[2]], target: [...this.target] }
  }

  shake(dir: number, amplitude: number, frames: number, wait: number, count: number): void {
    const end: V3 = dir === 1 ? [amplitude, 0, 0] : [0, amplitude, 0]
    const m: Move = { type: MOVE.shake, stepTime: frames, stepTimeReset: frames, wait: 0, waitReset: wait, count: count * 4, start: [0, 0, 0], end, step: [0, 0, 0] }
    const st = frames ? Math.trunc((amplitude * 4096) / (frames * 4096)) : 0
    if (dir === 1) m.step[0] = st
    else m.step[1] = st
    this.shakeMove = m
  }

  update(): void {
    if (!this.moving) return
    if (this.wait !== 0) {
      this.wait--
      return
    }
    this.wait = this.waitReset
    if (this.brake !== 0 && --this.brake === 0) {
      for (const s of [this.stepPos, this.stepTarget]) for (let k = 0; k < 3; k++) if (s[k] >> 1) s[k] >>= 1
    }
    const done = { v: true } // partagé entre position et cible, comme le jeu
    if (this.movePos) {
      for (let k = 0; k < 3; k++) stepTo(this.pos, k, this.stepPos[k], this.goalPos[k], done)
      if (done.v) this.movePos = false
    }
    if (this.moveTarget) {
      for (let k = 0; k < 3; k++) stepTo(this.target, k, this.stepTarget[k], this.goalTarget[k], done)
      if (done.v) this.moveTarget = false
    }
    if (this.shakeMove && runMove(this.shakeMove, this.shakeOff)) this.shakeMove = null
    this.angles()
  }

  private angles(): void {
    const { eye, target } = this.real()
    const d: V3 = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]
    this.pitch = atan2Idx(d[1], d[2])
    this.yaw = atan2Idx(d[2], d[0])
    this.distance = Math.round(Math.hypot(...d))
  }
}

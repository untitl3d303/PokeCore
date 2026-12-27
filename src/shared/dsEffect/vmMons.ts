// Monstres (et dresseurs) pendant une animation DS : ce que les commandes 18-34 de la machine d'effets leur font
// (logique pure, virgule fixe 1 = 4096). Une nouvelle tâche sur le même canal remplace l'ancienne.
import { cosIdx, sinIdx } from './fx'
import { fxDiv, fxMul, MOVE, newMove, runMove, type Move, type V3 } from './vmTween'
import { defaultPos, type DsStyle } from './vmPlace'

export interface MonFade {
  shown: number // force affichée, 0-16
  level: number // prochaine force
  active: boolean
  end: number
  step: number
  wait: number
  waitCount: number
  color: number // RGB555
}

export interface DsMonState {
  pos: V3 // place dans le terrain
  offset: V3 // décalage des cercles et secousses
  scaleOff: V3 // 4096 = taille normale (commande Scale)
  scale: V3 // taille de repos relative (vue large : 0.65 / 0.725)
  shadowScale: V3
  rot: number // rotation à l'écran : (rot >> 12) & 0xffff, 0x10000 = un tour
  alpha: number // 0-31
  mosaic: number // 0-15
  eyesClosed: boolean // 2e image des yeux (Blink)
  eyesLocked: boolean
  hidden: boolean
  savedHidden: boolean
  noShadow: boolean
  pause: number // 0 anime, 1 pause, 2 gel, 3 dégel
  fade: MonFade | null // fondu de couleur en cours ou gardé (level = force actuelle)
  anim: number | null // animation de la ROM demandée (PlayAnim)
  substitute: boolean
  transform: number | null // Morphing : image prise à cette position
  trainer: number | null // dresseur (type) posé par SetTrainer
  removed: boolean
}

type Channel = 'move' | 'scaleOff' | 'scale' | 'shadow' | 'rot' | 'blink' | 'alpha' | 'level'
interface Task {
  pos: number
  ch: Channel
  run: (m: DsMonState) => boolean // vrai = fini
}

const one = (): V3 => [4096, 4096, 4096]
const fresh = (pos: number, style: DsStyle): DsMonState => ({
  pos: defaultPos(pos, style), offset: [0, 0, 0], scaleOff: one(), scale: one(), shadowScale: one(), rot: 0, alpha: 31,
  mosaic: 0, eyesClosed: false, eyesLocked: false, hidden: false, savedHidden: false, noShadow: false, pause: 0,
  fade: null, anim: null, substitute: false, transform: null, trainer: null, removed: false
})

export class VmMons {
  readonly mons = new Map<number, DsMonState>()
  private tasks: Task[] = []

  constructor(
    present: number[],
    private readonly style: DsStyle = 0
  ) {
    for (const p of present) this.mons.set(p, fresh(p, style))
  }

  exists = (pos: number): boolean => {
    const m = this.mons.get(pos)
    return !!m && !m.removed
  }

  /** SetTrainer : dresseur posé à la place 8-13. */
  addTrainer(pos: number, type: number, at: V3): void {
    this.mons.set(pos, { ...fresh(pos, this.style), pos: [...at], trainer: type })
  }

  get(pos: number): DsMonState | null {
    const m = this.mons.get(pos)
    return m && !m.removed ? m : null
  }

  busy(pos: number): boolean {
    const m = this.get(pos)
    if (!m) return false
    return (m.fade?.active ?? false) || this.tasks.some((t) => t.pos === pos)
  }

  anyBusy(): boolean {
    for (let p = 0; p < 8; p++) if (this.busy(p)) return true
    return false
  }

  private add(pos: number, ch: Channel, run: Task['run']): void {
    this.tasks = this.tasks.filter((t) => t.pos !== pos || t.ch !== ch)
    this.tasks.push({ pos, ch, run })
  }

  private moveTask(pos: number, ch: Channel, field: 'pos' | 'scaleOff' | 'scale' | 'shadowScale', mv: Move): void {
    this.add(pos, ch, (m) => runMove(mv, m[field]))
  }

  /** MovePosition : type 1 relatif (x inversé côté adversaire), 5 retour en glissant, 6 retour immédiat. */
  movePosition(pos: number, type: number, dest: V3, frames: number, wait: number, count: number): void {
    const m = this.get(pos)
    if (!m) return
    const start: V3 = [...m.pos]
    dest = [...dest]
    if (type === MOVE.step) {
      dest[0] = pos & 1 ? start[0] - dest[0] : dest[0] + start[0]
      dest[1] += start[1]
      dest[2] += start[2]
    }
    if (type === 5 || type === 6) {
      dest = defaultPos(pos, this.style)
      type = type === 5 ? MOVE.step : MOVE.jump
    }
    if (type === MOVE.jump) {
      m.pos = dest
      return
    }
    this.moveTask(pos, 'move', 'pos', newMove(type, start, dest, frames, wait, count, true))
  }

  moveVec(pos: number, what: 'scaleOff' | 'scale' | 'shadowScale', type: number, dest: V3, frames: number, wait: number, count: number): void {
    const m = this.get(pos)
    if (!m) return
    // le jeu part de la taille (scaleOff) même pour l'ombre : bogue gardé
    const start: V3 = [...(what === 'shadowScale' ? m.scaleOff : m[what])]
    const ch: Channel = what === 'scaleOff' ? 'scaleOff' : what === 'scale' ? 'scale' : 'shadow'
    if (type === MOVE.jump) {
      m[what] = [...dest]
      return
    }
    this.moveTask(pos, ch, what, newMove(type, start, dest, frames, wait, count, false))
  }

  /** Valeur simple (rotation, alpha, mosaïque) déplacée comme un vecteur dont seul x (ou z) sert. */
  moveScalar(pos: number, what: 'rot' | 'alpha' | 'mosaic', type: number, end: number, frames: number, wait: number, count: number): void {
    const m = this.get(pos)
    if (!m) return
    const rot = what === 'rot'
    const cur = rot ? m.rot : m[what] * 4096
    const k = rot ? 2 : 0
    const start: V3 = [0, 0, 0]
    const dest: V3 = [0, 0, 0]
    start[k] = cur
    dest[k] = rot ? end : end * 4096
    const v: V3 = [...start]
    const mv = newMove(type, start, dest, frames, wait, count, rot)
    const set = (s: DsMonState): void => {
      if (rot) s.rot = v[2]
      else s[what as 'alpha' | 'mosaic'] = v[0] >> 12
    }
    if (type === MOVE.jump) {
      runMove(mv, v)
      set(m)
      return
    }
    this.add(pos, rot ? 'rot' : what === 'alpha' ? 'alpha' : 'level', (s) => {
      const done = runMove(mv, v)
      set(s)
      return done
    })
  }

  /** Cercle (mode : bit 0 sens, bits 1-2 plan ZY/XZ/XY ; start : où est le centre). */
  circle(pos: number, mode: number, start: number, r1: number, r2: number, frames: number, wait: number, count: number, turnWait: number): void {
    if (!this.get(pos) || frames === 0) return
    // côté adversaire : centre de l'autre côté, sauf départs 2-3 dans les plans ZY et XY
    const keep = (mode <= 1 || mode === 4 || mode === 5) && start >= 2
    if (pos & 1 && !keep) start ^= 1
    let angle = mode & 1 ? 0x10000 : 0
    const speed = Math.trunc(0x10000 / frames)
    let waitCount = 0
    let turnLeft = 0
    let left = count
    this.add(pos, 'move', (m) => {
      if (turnLeft !== 0) turnLeft--
      else if (waitCount === wait) {
        waitCount = 0
        angle += mode & 1 ? -speed : speed
        if (angle < 0 || angle > 0xffff) {
          angle &= 0xffff
          left--
          turnLeft = turnWait
        }
        const off: V3 = [0, 0, 0]
        if (left !== 0) {
          const idx = start < 2 ? (angle + 0x4000) & 0xffff : angle
          let a: number
          let b: number
          if (start === 0) (a = -fxMul(sinIdx(idx), r1) + r1, b = -fxMul(cosIdx(idx), r2))
          else if (start === 1) (a = fxMul(sinIdx(idx), r1) - r1, b = fxMul(cosIdx(idx), r2))
          else if (start === 2) (a = -fxMul(sinIdx(idx), r1), b = -fxMul(cosIdx(idx), r2) + r2)
          else (a = fxMul(sinIdx(idx), r1), b = fxMul(cosIdx(idx), r2) - r2)
          const plane = (mode & 7) >> 1
          if (plane === 1) (off[0] = a, off[2] = b)
          else if (plane === 2) (off[0] = a, off[1] = b)
          else (off[2] = a, off[1] = b)
        }
        m.offset = off
      } else waitCount++
      return left === 0
    })
  }

  /** Secousse sinusoïdale (angles en idx << 12). */
  shake(pos: number, axis: number, startAngle: number, endAngle: number, amplitude: number, frames: number): void {
    if (!this.get(pos) || frames <= 0) return
    let angle = startAngle
    const speed = fxDiv(endAngle - startAngle, frames << 12)
    let left = frames
    this.add(pos, 'move', (m) => {
      angle += speed
      const v = fxMul(sinIdx((angle & 0xffff000) >> 12), amplitude)
      m.offset = axis ? [0, v, 0] : [v, 0, 0]
      if (--left === 0) {
        m.offset = [0, 0, 0]
        return true
      }
      return false
    })
  }

  /** Yeux : 2 = clignements répétés (times aller-retour), 3 fermés, 4 ouverts. */
  blink(pos: number, type: number, wait: number, times: number): void {
    const m = this.get(pos)
    if (!m) return
    if (type === 3) this.eyes(m, 'set')
    else if (type === 4) this.eyes(m, 'clear')
    else if (type === 2) {
      let w = 0
      let left = times * 2
      this.add(pos, 'blink', (s) => {
        if (w === 0) {
          w = wait
          this.eyes(s, 'toggle')
          if (--left === 0) {
            this.eyes(s, 'clear')
            return true
          }
        } else w--
        return false
      })
    }
  }

  private eyes(m: DsMonState, mode: 'set' | 'clear' | 'toggle'): void {
    if (m.eyesLocked) return
    m.eyesClosed = mode === 'toggle' ? !m.eyesClosed : mode === 'set'
  }

  /** Visibilité : 0 montrer, 1 cacher, 2 basculer, 3 noter puis cacher, 4 rétablir. */
  vanish(pos: number, mode: number): void {
    const m = this.get(pos)
    if (!m) return
    if (mode === 0) m.hidden = false
    else if (mode === 1) m.hidden = true
    else if (mode === 2) m.hidden = !m.hidden
    else if (mode === 3) {
      if (m.hidden) m.savedHidden = true
      m.hidden = true
    } else if (mode === 4) {
      if (m.savedHidden) m.savedHidden = false
      else m.hidden = false
    }
  }

  restoreAll(): void {
    for (const p of this.mons.keys()) this.vanish(p, 4)
  }

  /** Fondu de couleur : niveau 0-16 vers end ; wait < 0 = plusieurs niveaux par image. */
  fade(pos: number, start: number, end: number, wait: number, color: number): void {
    const m = this.get(pos)
    if (!m) return
    wait = (wait << 24) >> 24 // le jeu le passe en octet signé
    const step = (wait < 0 ? 1 - wait : 1) * (start > end ? -1 : 1)
    m.fade = { shown: m.fade?.shown ?? 0, level: start, end, step, wait: wait < 0 ? 0 : wait, waitCount: 0, color, active: true }
  }

  /** Une image : tâches dans l'ordre de création, puis fondus de couleur. */
  update(): void {
    for (const t of [...this.tasks]) {
      const m = this.get(t.pos)
      if (!m || t.run(m)) this.tasks.splice(this.tasks.indexOf(t), 1)
    }
    for (const m of this.mons.values()) {
      const f = m.fade
      if (!f?.active) continue
      if (f.waitCount === 0) {
        f.shown = f.level
        if (f.level === f.end) f.active = false
        else {
          f.level += f.step
          if ((f.step >= 0 && f.level >= f.end) || (f.step < 0 && f.level <= f.end)) f.level = f.end
        }
        f.waitCount = f.wait
      } else f.waitCount--
    }
  }

  /** Fin de l'animation : tout revient à la normale. */
  reset(): void {
    this.tasks = []
    for (const [p, m] of this.mons) {
      if (m.trainer !== null) this.mons.delete(p)
      else if (!m.removed) this.mons.set(p, { ...fresh(p, this.style), hidden: m.hidden, substitute: m.substitute })
    }
  }
}

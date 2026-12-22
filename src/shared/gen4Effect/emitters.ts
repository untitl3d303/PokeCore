// Réglage d'un émetteur de particules à sa création, selon le numéro donné par le script : place, axe,
// forces (aimant, convergence, pesanteur, tourbillon). Les réglages détaillés suivent la commande dans le script.
import type { Emitter } from '../dsEffect/particles'
import type { Behavior } from '../dsEffect/spa'
import { PIXEL, POS, worldPos } from './world'

export interface EmitterCtx {
  attacker: number
  defender: number
  type: (battler: number) => number
  table: Int32Array
  /** Bloc de réglages suivant du script (vide s'il n'y en a pas). */
  extra: () => number[]
}

type V = [number, number, number]

const side = (type: number): number => type & 1
const dirOf = (c: EmitterCtx, b: number): number => (side(c.type(b)) ? -1 : 1)
const at = (c: EmitterCtx, b: number, use: number = POS.normal): V => worldPos(c.table, c.type(b), use)
const sideAt = (c: EmitterCtx, b: number): V => worldPos(c.table, side(c.type(b)), POS.normal)

function axisTo(from: V, to: V): V {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const l = Math.hypot(...d) || 1
  return [Math.round((d[0] / l) * 4096), Math.round((d[1] / l) * 4096), Math.round((d[2] / l) * 2048)]
}

// Copie de la ressource avant de changer une force : les autres émetteurs gardent les réglages du fichier.
function force<K extends Behavior['kind']>(e: Emitter, kind: K): Extract<Behavior, { kind: K }> | null {
  const i = e.res.behaviors.findIndex((b) => b.kind === kind)
  if (i < 0) return null
  const behaviors = e.res.behaviors.slice()
  const copy = { ...behaviors[i] } as Extract<Behavior, { kind: K }>
  behaviors[i] = copy
  e.res = { ...e.res, behaviors }
  return copy
}

function target(e: Emitter, kind: 'magnet' | 'convergence', p: V): void {
  const b = force(e, kind)
  if (b) (b.x = p[0]), (b.y = p[1]), (b.z = p[2])
}

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const signed = (v: V, mode: number, s: number): V => {
  const on = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]][mode] ?? []
  return v.map((x, i) => (on.includes(i) ? x * s : x)) as V
}

export function setupEmitter(cb: number, e: Emitter, c: EmitterCtx): void {
  const a = c.attacker
  const d = c.defender
  const set = (p: V): void => void (e.pos = [...p])
  switch (cb) {
    case 1: return set(at(c, 1))
    case 2: return set(at(c, 0))
    case 3: case 21: return set(at(c, a))
    case 4: return set(at(c, d))
    case 17: return generic(e, c)
    case 18: {
      const t: Record<string, [number, number]> = { '2.3': [-16, 16], '2.5': [-16, 16], '3.2': [32, 0], '3.4': [32, 0], '4.3': [16, 0], '4.5': [4, 0], '5.2': [-16, 24], '5.4': [0, 24] }
      const [x, y] = t[`${c.type(a)}.${c.type(d)}`] ?? [0, 0]
      return set([x * PIXEL, y * PIXEL, 0])
    }
    case 19: return set(sideAt(c, a))
    case 20: return set(sideAt(c, d))
  }
  if (cb < 5 || cb > 16) return
  // 5-16 : émetteur au départ, axe vers l'arrivée (6 : sens inverse), puis éventuellement une cible de force
  const [from, to] = cb === 6 ? [d, a] : [a, d]
  const start = at(c, from)
  set(start)
  e.axis = axisTo(start, at(c, to))
  if (cb < 7) return
  const kind = cb <= 11 ? 'convergence' : 'magnet'
  const mode = cb <= 11 ? cb - 7 : cb - 12 // 0 signe, 1 centre, 2 attaquant, 3 défenseur, 4 donné
  const s = dirOf(c, a)
  const cur = e.res.behaviors.find((b) => b.kind === kind) as { x: number; y: number; z: number } | undefined
  let t: V
  if (mode === 0) t = cur ? [cur.x * s, cur.y * s, cur.z * s] : [0, 0, 0]
  else if (mode === 1) t = sub([0, 3200 * s, 0], start)
  else if (mode === 4) {
    const p = c.extra()
    t = sub(signed([p[0] ?? 0, p[1] ?? 0, p[2] ?? 0], p[3] ?? 0, s), start)
  } else {
    // 9 / 14 : attaquant ; 10 / 15 : défenseur
    const toDefender = cb === 10 || cb === 15
    t = sub(at(c, toDefender ? d : a), start)
  }
  if (cur) target(e, kind, t)
}

function generic(e: Emitter, c: EmitterCtx): void {
  const [priority = 0, targetMode = 0, posMode = 0, axisMode = 0, bhvMode = 0, camera = 0] = c.extra()
  const reversed = targetMode === 1 || targetMode === 3
  const start = reversed ? c.defender : c.attacker
  const end = reversed ? c.attacker : c.defender
  const flip = (f: number): number => (f === 1 ? 1 : dirOf(c, start))
  const offset = (p: V): V => {
    const [f = 0, x = 0, y = 0, z = 0] = c.extra()
    const s = flip(f)
    return [p[0] + x * s, p[1] + y * s, p[2] + z * s]
  }
  const USE: Record<number, number> = { 1: 0, 6: 1, 8: 11, 10: 2, 14: 3, 16: 4, 18: 5, 20: 6, 22: 7, 24: 8, 26: 9 }
  let pos: V | null = null
  if (USE[posMode] !== undefined) pos = at(c, start, USE[posMode])
  else if (USE[posMode - 1] !== undefined) pos = at(c, end, USE[posMode - 1])
  else if (posMode === 3) pos = offset([0, 0, 0])
  else if (posMode === 4) pos = offset(at(c, start))
  else if (posMode === 5) pos = offset(at(c, end))
  else if (posMode === 12) pos = offset(sideAt(c, c.attacker))
  else if (posMode === 13) pos = offset(sideAt(c, c.defender))
  else if (posMode === 34) pos = at(c, start)
  else if (posMode === 28) pos = [11489, 0, 0]
  else if (posMode >= 30) pos = at(c, start)
  if (pos) e.pos = [...pos]
  if (axisMode) e.axis = axisTo(at(c, start), at(c, end))
  const here = pos ?? e.pos
  for (let v = 1; v < 14; v++) {
    if (!(bhvMode & (1 << v)) || v === 2 || v === 3 || (v > 7 && v < 12)) continue
    const [mode = 255, f = 0, x = 0, y = 0, z = 0] = c.extra()
    const s = flip(f)
    const explicit: V = [x * s, y * s, z * s]
    const battler = mode === 2 ? start : mode === 3 ? end : null
    const point = (fileValue: V): V | null => {
      if (mode === 0) return [fileValue[0] * s, fileValue[1] * s, fileValue[2] * s]
      if (mode === 1) return explicit
      if (mode === 4) return at(c, end).map((n) => (y ? Math.trunc((n * x) / y) : n)) as V
      return battler === null ? null : at(c, battler)
    }
    if (v === 1) {
      const g = force(e, 'gravity')
      if (g && mode === 1) (g.x = explicit[0]), (g.y = explicit[1]), (g.z = explicit[2])
    } else if (v === 4 || v === 12) {
      const kind = v === 4 ? 'magnet' : 'convergence'
      const cur = force(e, kind)
      const p = cur && point([cur.x, cur.y, cur.z])
      if (cur && p) (cur.x = p[0] - here[0]), (cur.y = p[1] - here[1]), (cur.z = v === 4 ? p[2] : p[2] - here[2])
    } else if (v === 5 || v === 13) {
      const cur = force(e, v === 5 ? 'magnet' : 'convergence')
      if (cur && (mode === 0 || mode === 1)) cur.force = (mode === 1 ? x : cur.force) * s
    } else {
      const spin = force(e, 'spin')
      if (spin && (mode === 0 || mode === 1)) {
        if (v === 6) spin.angle = ((mode === 1 ? x : spin.angle) * s) & 0xffff
        else spin.axis = mode === 1 ? x : spin.axis
      }
    }
  }
  if (camera === 2) c.extra()
  if (priority === 1 || priority === 2) {
    const player = c.type(end) === 0
    e.pos[2] = priority === 1 ? (player ? 256 : -5120) : player ? 0 : -5376
  }
}

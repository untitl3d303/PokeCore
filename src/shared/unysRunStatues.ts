// Scripts d'Unys, statues de la 7e arène : étage et colonne du joueur, sens ouverts, trajet, Vétérans. Les tables de la
// ROM arrivent en arguments des instructions « u_statue » (voir nds/gen5/unysStatues).
import type { SinnohOp } from './sinnohRun/types'
import { unysBeaten, unysVar } from './unysFlags'
import { unysStageOp } from './unysRunStage'

export const UNYS_STATUE_TIER = 0x7da0
export const UNYS_STATUE_COLUMN = 0x7da1 // gauche 0, droite 1, centre 2
const CENTER = 2
const TOP = 3 // étage du Champion
const OPEN = [0x4000, 0x4001, 0x4002, 0x4003] // haut, bas, gauche, droite : ce que les déclencheurs lisent
const PROGRESS = [0x40cf, 0x40d0, 0x40d1] // par étage : 1 bouton à enfoncer, 2 enfoncé
const VETERANS = [[381], [383, 382], [384, 385]] // par étage : en battre un suffit
// Sens ouverts selon l'état de la statue (bit 0 haut, 1 bas, 2 gauche, 3 droite), rangés dans le code du jeu
const MASKS = [0, 0b1111, 0b1110, 0b0011, 0b1100, 0b0100, 0b1000, 0b0010, 0b0001]
const PLAYER = 255
const BELOW = 1 // Vétéran du bas : sous la tête du Champion, que la salle à plat mettrait en travers du chemin

export const statueMask = (stages: number[], tier: number, column: number, cleared: boolean): number =>
  MASKS[stages[(tier * 3 + column) * 2 + (cleared ? 1 : 0)]] ?? 0

/** Place atteinte : [étage, colonne]. */
export function statueNext(tier: number, column: number, dir: number): [number, number] {
  if (dir < 2) return [tier + (dir ? -1 : 1), column]
  if (column !== CENTER) return [tier, CENTER]
  return [tier, dir === 2 ? 0 : 1]
}

export interface Rider { actor: number; x: number; z: number }
export interface StatueMove { tier: number; column: number; dir: number; frames: number; x: number; z: number; shake: boolean; riders: Rider[] }
export interface StatuePlace { tier: number; column: number; x: number; z: number; riders: Rider[] }
export interface StatueData { stages: number[]; moves: StatueMove[]; places: StatuePlace[] }

/** 24 états ; nombre de trajets, chacun [étage, colonne, sens, images, x, z, secousse, n, (acteur, x, z)*n] ; places. */
export function statueParse(a: number[]): StatueData {
  let at = 24
  const next = (): number => a[at++]
  const riders = (): Rider[] => Array.from({ length: next() }, () => ({ actor: next(), x: next(), z: next() }))
  const moves = Array.from({ length: next() }, () => ({ tier: next(), column: next(), dir: next(), frames: next(), x: next(), z: next(), shake: !!next(), riders: riders() }))
  const places: StatuePlace[] = []
  while (at < a.length) places.push({ tier: next(), column: next(), x: next(), z: next(), riders: riders() })
  return { stages: a.slice(0, 24), moves, places }
}

const cleared = (tier: number, progress: number, beaten: (n: number) => boolean): boolean => progress === 2 && !!VETERANS[tier]?.some(beaten)

export interface StatueStep { tier: number; column: number; dir: number; beat: number | null }

/**
 * Le chemin le plus court de l'entrée au dernier étage quand le joueur ne bat que les dresseurs de `willing` ; `beat` :
 * celui à battre avant de partir. null : impossible.
 */
export function statueRoute(data: StatueData, willing: number[]): StatueStep[] | null {
  interface State { tier: number; column: number; done: number[]; progress: number[]; beat: number | null; path: StatueStep[] }
  const todo: State[] = [{ tier: 0, column: CENTER, done: [], progress: [0, 0, 0], beat: null, path: [] }]
  const seen = new Set<string>()
  const near = (s: State, n: number): boolean => (s.tier === 0 ? n === VETERANS[0][0] : s.column === (n === 383 || n === 385 ? 0 : 1))
  const add = (s: State): void => {
    const key = `${s.tier},${s.column},${s.done},${s.progress}`
    if (!seen.has(key)) (seen.add(key), todo.push(s))
  }
  for (let i = 0; i < todo.length; i++) {
    const s = todo[i]
    if (s.tier === 3) return s.path
    // parler à un Vétéran à portée
    const foe = VETERANS[s.tier].find((n) => willing.includes(n) && !s.done.includes(n) && near(s, n))
    if (foe !== undefined) add({ ...s, done: [...s.done, foe], beat: foe, progress: s.progress.map((v, t) => (t === s.tier && !v ? 1 : v)) })
    // le bouton de l'entrée s'enfonce en marchant dessus
    const progress = s.tier === 0 && s.column === CENTER && s.progress[0] === 1 ? [2, s.progress[1], s.progress[2]] : s.progress
    const open = statueMask(data.stages, s.tier, s.column, cleared(s.tier, progress[s.tier], (n) => s.done.includes(n)))
    const pending = progress[1] === 1 ? 1 : progress[2] === 1 ? 2 : 0 // celui des autres s'enfonce au trajet suivant
    for (let dir = 0; dir < 4; dir++) {
      if (!((open >> dir) & 1)) continue
      const [tier, column] = statueNext(s.tier, s.column, dir)
      add({ tier, column, done: s.done, beat: null, progress: progress.map((v, t) => (pending && t === pending ? 2 : v)), path: [...s.path, { tier: s.tier, column: s.column, dir, beat: s.beat }] })
    }
  }
  return null
}

export const unysStatueOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('u_statue')) return null
  const { vars, host, flags } = c
  const at = (): [number, number] => [vars[UNYS_STATUE_TIER] ?? 0, vars[UNYS_STATUE_COLUMN] ?? CENTER]
  const origin = c.state.unys?.origin ?? [0, 0]
  const ride = (riders: Rider[]): void => {
    for (const r of riders) host.setObjectPos?.(r.actor, r.x - origin[0], r.z - origin[1])
    host.showObject?.(BELOW, at()[0] < TOP)
  }
  const open = (stages: number[]): void => {
    const [tier, column] = at()
    const done = tier < 3 && cleared(tier, vars[unysVar(PROGRESS[tier])] ?? 0, (n) => flags.has(unysBeaten(n)))
    const mask = statueMask(stages, tier, column, done)
    OPEN.forEach((v, dir) => (vars[v] = (mask >> dir) & 1))
  }
  switch (op) {
    case 'u_statue': { // sens, puis les tables
      const data = statueParse(a.slice(1))
      const [tier, column] = at()
      const move = data.moves.find((m) => m.tier === tier && m.column === column && m.dir === a[0])
      if (!move) return true
      const pending = [1, 2].find((t) => vars[unysVar(PROGRESS[t])] === 1)
      if (pending) vars[unysVar(PROGRESS[pending])] = 2
      ;[vars[UNYS_STATUE_TIER], vars[UNYS_STATUE_COLUMN]] = statueNext(tier, column, a[0])
      const ride3d = host.ds?.('mech3d', 'statue', 'move', tier, column, a[0]) // vue en 3D : la tête suit sa courbe
      await unysStageOp('u_slide', [PLAYER, move.x, move.z, Math.min(120, move.frames * 2)], c)
      await ride3d
      ride(move.riders)
      await host.ds?.('mech3d', 'done')
      if (move.shake) await unysStageOp('u_shake', [16], c)
      open(data.stages)
      return true
    }
    case 'u_statuevars': open(statueParse(a).stages); return true
    case 'u_statueplace': {
      const [tier, column] = at()
      ride(statueParse(a).places.find((p) => p.tier === tier && p.column === column)?.riders ?? [])
      await host.ds?.('mech3d', 'statue', 'place', tier, column)
      return true
    }
    case 'u_statuereset': { // à chaque entrée ; une partie reprise en haut garde sa place
      const [tier, column] = at()
      const here = statueParse(a).places.find((p) => p.tier === tier && p.column === column)
      const p = host.playerPos?.()
      if (tier && here && p && Math.abs(p.x + origin[0] - here.x) <= 2 && Math.abs(p.y + origin[1] - here.z) <= 4) return true
      ;[vars[UNYS_STATUE_TIER], vars[UNYS_STATUE_COLUMN]] = [0, CENTER]
      return true
    }
    case 'u_statuebutton': vars[unysVar(PROGRESS[a[0]] ?? PROGRESS[0])] = 2; return true
  }
  return null
}

import type { Side } from '@pkmn/sim'
import type { SimMon } from './simTypes'
import type { StoredMon } from '@shared/mon'
import { orderParty } from './battleSetup'
import { typeEffect } from './battleFoe'
import { gameDex } from './gameData'

// Combats doubles (2 monstres de chaque côté) : choix des cibles, file des choix du joueur, IA adverse à 2 lanceurs.
// Dans Showdown, une cible se note par sa place : 1 ou 2 = monstre d'en face, -1 ou -2 = son propre côté.

export type Slot = 0 | 1

// Cibles d'attaque qui demandent un choix en double (les autres touchent tout le monde, ou soi-même).
const CHOOSE = new Set(['normal', 'any', 'adjacentFoe', 'adjacentAlly', 'adjacentAllyOrSelf'])

export interface TargetOption {
  label: string
  side: Slot // 0 = côté du lanceur, 1 = en face
  slot: Slot
  loc: number // numéro de cible pour Showdown
}

const alive = (p: SimMon | null | undefined): p is SimMon => !!p && !p.fainted && p.hp > 0

export function needsTarget(target: string): boolean {
  return CHOOSE.has(target)
}

// Cibles possibles d'une attaque lancée depuis la place `slot` : `own` = côté du lanceur, `other` = en face.
export function targetOptions(target: string, slot: Slot, own: Side, other: Side, label: (p: SimMon) => string): TargetOption[] {
  if (!CHOOSE.has(target)) return []
  const out: TargetOption[] = []
  if (target !== 'adjacentAlly' && target !== 'adjacentAllyOrSelf') {
    other.active.forEach((p, i) => {
      if (alive(p)) out.push({ label: label(p), side: 1, slot: i as Slot, loc: i + 1 })
    })
  }
  const me = own.active[slot]
  if (target === 'adjacentAllyOrSelf' && alive(me)) out.push({ label: label(me), side: 0, slot, loc: -(slot + 1) })
  const ally = own.active[1 - slot]
  if (target !== 'adjacentFoe' && alive(ally)) out.push({ label: label(ally), side: 0, slot: (1 - slot) as Slot, loc: -(2 - slot) })
  return out
}

// Cible par défaut quand il n'y a pas de choix possible (Showdown recible tout seul si elle est K.O.).
export function defaultLoc(target: string, slot: Slot): number {
  if (target === 'adjacentAlly') return -(2 - slot)
  if (target === 'adjacentAllyOrSelf') return -(slot + 1)
  return 1
}

// Ordre d'entrée en double : les deux premiers monstre en état de se battre passent en tête.
export function orderPartyDoubles(party: StoredMon[]): StoredMon[] {
  const a = orderParty(party)
  if (a.length < 2) return a
  return [a[0], ...orderParty(a.slice(1))]
}

// Choix du joueur, place par place ; les places sans choix (K.O., pas de remplaçant) « passent ».
export class ChoiceQueue {
  private cmds: (string | undefined)[] = [undefined, undefined]
  size = 2 // places de chaque côté (3 en combat triple)
  private need: number[] = []
  private pos = 0
  readonly switched = new Set<number>() // monstre déjà choisis pour entrer (pas deux fois le même)

  reset(need: number[]): void {
    this.need = need
    this.pos = 0
    this.cmds = new Array(this.size).fill(undefined)
    this.switched.clear()
  }

  current(): Slot | null {
    return (this.need[this.pos] ?? null) as Slot | null
  }

  // Enregistre le choix de la place courante ; vrai quand toutes les places ont choisi.
  push(cmd: string): boolean {
    const s = this.current()
    if (s === null) return true
    this.cmds[s] = cmd
    this.pos++
    return this.current() === null
  }

  // monstre du partenaire piloté par l'IA : sa commande est posée d'avance (après reset)
  preset(slot: number, cmd: string): void {
    this.cmds[slot] = cmd
  }

  command(): string {
    return Array.from(this.cmds, (c) => c ?? 'pass').join(', ')
  }

  // 2 contre 2 : chaque joueur ne commande qu'une place
  commandFor(slot: number): string {
    return this.cmds[slot] ?? 'pass'
  }
}

interface ReqMove {
  move: string
  id?: string
  pp?: number
  disabled?: boolean
  target?: string
}

interface FoeRequest {
  forceSwitch?: boolean[]
  active?: { moves: ReqMove[] }[]
  side?: { pokemon: { active: boolean; condition: string; ident?: string }[] }
}

// Cible préférée de l'IA : le monstre du joueur sur lequel sa meilleure attaque fait le plus de dégâts (hasard en cas d'égalité).
function pickTarget(foe: SimMon, moves: ReqMove[], mine: Side, rng: () => number): { mon: SimMon; slot: Slot } | null {
  const opts = mine.active.map((p, i) => ({ mon: p, slot: i as Slot })).filter((o) => alive(o.mon))
  if (opts.length === 0) return null
  const score = (t: SimMon): number =>
    Math.max(
      0,
      ...moves
        .filter((m) => !m.disabled && (m.pp ?? 1) > 0)
        .map((m) => {
          const dm = gameDex.moves.get(m.id ?? m.move)
          if (dm.category === 'Status') return 0
          const stab = foe.getTypes().includes(dm.type) ? 1.5 : 1
          return (dm.basePower || 40) * stab * typeEffect(dm.type, t.getTypes())
        })
    )
  const scored = opts.map((o) => ({ ...o, s: score(o.mon) + rng() * 0.01 }))
  scored.sort((a, b) => b.s - a.s)
  return scored[0]
}

// Commande complète du dresseur adverse en double (« move 1 2, switch 3 », etc.).
// `pick` choisit l'attaque (numéro dans la liste) de `foe` contre `target` : IA de la ROM ou IA de secours.
// `chooseTarget` (Difficile / Hardcore) remplace le choix de cible habituel.
export function foeDoublesCommand(
  req: FoeRequest,
  foeSide: Side,
  mine: Side,
  pick: (foe: SimMon, target: SimMon, moves: ReqMove[]) => number,
  rng: () => number = Math.random,
  chooseTarget?: (foe: SimMon, moves: ReqMove[], opts: SimMon[]) => SimMon | null,
  ownerOf?: (uid: string) => 0 | 1 // deux dresseurs adverses : chaque place n'accepte que les monstres de son dresseur
): string {
  const cmds: string[] = []
  if (req.forceSwitch) {
    const team = req.side?.pokemon ?? []
    const bench = team.map((m, i) => ({ m, i })).filter(({ m }) => !m.active && !m.condition.endsWith('fnt')).map(({ i }) => i)
    for (let s = 0; s < 2; s++) {
      let next: number | undefined
      if (req.forceSwitch[s]) {
        const k = ownerOf ? bench.findIndex((i) => ownerOf((team[i].ident ?? '').slice((team[i].ident ?? '').indexOf(': ') + 2)) === s) : 0
        next = k >= 0 ? bench.splice(k, 1)[0] : undefined
      }
      cmds.push(next === undefined ? 'pass' : `switch ${next + 1}`)
    }
    return cmds.join(', ')
  }
  for (let s = 0; s < 2; s++) {
    const foe = foeSide.active[s]
    const moves = req.active?.[s]?.moves ?? []
    if (!alive(foe) || moves.length === 0) {
      cmds.push('pass')
      continue
    }
    let tgt = pickTarget(foe, moves, mine, rng)
    if (chooseTarget && tgt) {
      const opts = mine.active.filter((p) => alive(p))
      const best = chooseTarget(foe, moves, opts)
      if (best) tgt = { mon: best, slot: mine.active.indexOf(best) as Slot }
    }
    let idx = tgt ? pick(foe, tgt.mon, moves) : 0
    if (idx < 0 || idx >= moves.length) idx = 0
    const m = moves[idx]
    const target = m.target // absent (attaque en cours ou verrouillée) : le simulateur refuse toute cible
    let loc = ''
    if (target && needsTarget(target)) {
      const isFoeTarget = target !== 'adjacentAlly' && target !== 'adjacentAllyOrSelf'
      loc = ` ${isFoeTarget && tgt ? tgt.slot + 1 : defaultLoc(target, s as Slot)}`
    }
    cmds.push(`move ${idx + 1}${loc}`)
  }
  return cmds.join(', ')
}

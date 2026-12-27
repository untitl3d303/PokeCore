// Combats triples d'Unys : cibles selon la portée (adjacence), déplacement vers le centre, choix de l'adversaire.
// Le simulateur fait les règles (portée, dégâts répartis, recentrage à un contre un) ; ici, ce qu'on lui demande.
import type { Battle } from '@pkmn/sim'
import type { StoredMon } from '@shared/mon'
import type { TriSlot } from '@shared/battle'
import { orderParty } from './battleSetup'
import { needsTarget } from './battleDoubles'
import { typeEffect } from './battleFoe'
import { gameDex } from './gameData'
import type { SimMon } from './simTypes'

export const TRIPLE_FORMAT = 'gen5triplescustomgame@@@!Team Preview'
export const TRIPLE_SLOTS: TriSlot[] = [0, 1, 2]
const EMPTY = 'vide-'

export const isEmptyPlace = (uid: string): boolean => uid.startsWith(EMPTY)

/** Les trois premiers monstres en état de se battre passent en tête ; places manquantes comblées par des vides K.O.
 *  (le simulateur veut trois monstres, la console laisse la place libre). */
export function triplePlayerTeam(party: StoredMon[]): StoredMon[] {
  const a = orderParty(party)
  const b = [a[0], ...orderParty(a.slice(1))]
  const out = b.length > 2 ? [b[0], b[1], ...orderParty(b.slice(2))] : b.filter(Boolean)
  for (let i = out.length; i < 3; i++) out.push({ ...out[0], uid: `${EMPTY}${i}`, currentHp: 0, status: undefined, heldItem: undefined })
  return out
}

const alive = (p: SimMon | null | undefined): p is SimMon => !!p && !p.fainted && p.hp > 0

/** Places visables (numéros du simulateur : 1 à 3 en face, -1 à -3 chez soi) selon la portée de l'attaque. */
function reach(battle: Battle, source: SimMon, target: string): { mon: SimMon | null; loc: number }[] {
  return [1, 2, 3, -1, -2, -3]
    .filter((loc) => battle.validTargetLoc(loc, source, target as never))
    .map((loc) => ({ loc, mon: (source.getAtLoc(loc) as SimMon | null) ?? null }))
}

export interface TripleOption {
  label: string
  side: 0 | 1
  slot: TriSlot
  loc: number
}

export function tripleOptions(battle: Battle, source: SimMon, target: string, label: (p: SimMon) => string): TripleOption[] {
  if (!needsTarget(target)) return []
  return reach(battle, source, target)
    .filter((o): o is { mon: SimMon; loc: number } => alive(o.mon))
    .map((o) => ({ label: label(o.mon), side: (o.loc > 0 ? 1 : 0) as 0 | 1, slot: (Math.abs(o.loc) - 1) as TriSlot, loc: o.loc }))
}

/** Personne à portée : le jeu lance quand même l'attaque, sur la première place permise. */
export const tripleDefaultLoc = (battle: Battle, source: SimMon, target: string): number => reach(battle, source, target)[0]?.loc ?? 1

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
  side?: { pokemon: { active: boolean; condition: string }[] }
}

const usable = (m: ReqMove): boolean => !m.disabled && (m.pp ?? 1) > 0

function damage(foe: SimMon, t: SimMon, m: ReqMove): number {
  const dm = gameDex.moves.get(m.id ?? m.move)
  if (dm.category === 'Status') return 0
  return (dm.basePower || 40) * (foe.getTypes().includes(dm.type) ? 1.5 : 1) * typeEffect(dm.type, t.getTypes())
}

/** Commande du dresseur à trois : attaque et cible à portée par place ; un monstre d'un bout qui n'atteint
 *  personne se déplace vers le centre. */
export function tripleFoeCommand(
  req: FoeRequest,
  battle: Battle,
  pick: (foe: SimMon, target: SimMon, moves: ReqMove[]) => number,
  rng: () => number = Math.random
): string {
  const side = battle.sides[1]
  if (req.forceSwitch) {
    const bench = (req.side?.pokemon ?? []).map((m, i) => ({ m, i })).filter(({ m }) => !m.active && !m.condition.endsWith('fnt')).map(({ i }) => i)
    return TRIPLE_SLOTS.map((s) => {
      const next = req.forceSwitch?.[s] ? bench.shift() : undefined
      return next === undefined ? 'pass' : `switch ${next + 1}`
    }).join(', ')
  }
  const mine = battle.sides[0].active.filter((p) => alive(p)) as SimMon[]
  let shifted = false
  return TRIPLE_SLOTS.map((s) => {
    const foe = side.active[s] as SimMon | undefined
    const moves = req.active?.[s]?.moves ?? []
    if (!alive(foe) || moves.length === 0) return 'pass'
    const near = mine.filter((p) => foe.isAdjacent(p))
    // le centre atteint tout le monde : seul un bout peut n'avoir personne en face
    if (near.length === 0 && s !== 1 && !shifted && mine.length > 0 && moves.length > 1) {
      shifted = true
      return 'shift'
    }
    const scored = near.map((t) => ({ t, s: Math.max(0, ...moves.filter(usable).map((m) => damage(foe, t, m))) + rng() * 0.01 }))
    const tgt = scored.sort((a, b) => b.s - a.s)[0]?.t
    let idx = tgt ? pick(foe, tgt, moves) : moves.findIndex(usable)
    if (idx < 0 || idx >= moves.length) idx = 0
    const target = moves[idx].target
    if (!target || !needsTarget(target)) return `move ${idx + 1}`
    const own = target === 'adjacentAlly' || target === 'adjacentAllyOrSelf'
    const loc = !own && tgt ? foe.getLocOf(tgt) : tripleDefaultLoc(battle, foe, target)
    return `move ${idx + 1} ${loc}`
  }).join(', ')
}

// Choix possibles à chaque tour (tirés de la demande du simulateur) et traduction des choix reçus.
import type { Battle, Side } from '@pkmn/sim'
import type { Names7 } from '@shared/battle7Text'
import type { Effect7, MoveChoice7, Ref7, Request7, Side7, SlotChoice7, SlotRequest7, Target7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { dex7 } from './battle7Data'

export type SimMon7 = Side['active'][number]

export interface ReqMove7 { move: string; id: string; pp?: number; maxpp?: number; target?: string; disabled?: boolean | string }
export interface Req7 {
  wait?: boolean
  forceSwitch?: boolean[]
  active?: { moves: ReqMove7[]; canMegaEvo?: boolean; canUltraBurst?: boolean; canZMove?: ({ move: string; target: string } | null)[]; trapped?: boolean }[]
  side?: { pokemon: { ident: string; condition: string; active: boolean }[] }
}

export const sideIndex = (side: Side7): 0 | 1 => (side === 'p1' ? 0 : 1)
export const requestOf = (battle: Battle, side: Side7): Req7 | null => (battle.sides[sideIndex(side)].activeRequest as Req7 | null) ?? null
const slotOfIdent = (ident: string): number => Number(ident.split(': ')[1])
const fainted = (condition: string): boolean => condition.endsWith(' fnt')

export function refOf(mon: SimMon7, side: Side7, names: Names7): Ref7 {
  const nick = (mon.set as { nick?: string }).nick
  return { side, pos: mon.isActive ? mon.position : -1, uid: `${side}-${mon.name}`, name: nick || names.species(dex7.species.get(mon.set.species).id) }
}

export function effectOf(moveId: string, target: SimMon7): Effect7 {
  const m = dex7.moves.get(moveId)
  if (m.category === 'Status') return 'normal'
  const types = target.getTypes()
  if (!dex7.getImmunity(m.type, types)) return 'immune'
  const e = dex7.getEffectiveness(m.type, types)
  return e > 0 ? 'super' : e < 0 ? 'resisted' : 'normal'
}

const PICK = new Set(['normal', 'any', 'adjacentFoe', 'adjacentAlly', 'adjacentAllyOrSelf'])

// Cibles d'une attaque : à choisir en double, sinon les monstres qu'elle touche (pour l'efficacité).
function targetsOf(battle: Battle, side: Side7, pos: number, moveId: string, kind: string, names: Names7): { needs: boolean; targets: Target7[] } {
  const me = battle.sides[sideIndex(side)]
  const foe = me.foe
  const foeSide: Side7 = side === 'p1' ? 'p2' : 'p1'
  const make = (m: SimMon7 | null | undefined, s: Side7, loc: number): Target7[] =>
    m && !m.fainted ? [{ loc, who: refOf(m, s, names), effect: effectOf(moveId, m) }] : []
  const foes = foe.active.flatMap((m, i) => make(m, foeSide, i + 1))
  const ally = me.active.flatMap((m, i) => (i === pos ? [] : make(m, side, -(i + 1))))
  const self = make(me.active[pos], side, -(pos + 1))
  const needs = battle.gameType === 'doubles' && PICK.has(kind)
  if (kind === 'self') return { needs: false, targets: self }
  if (kind === 'adjacentAlly') return { needs, targets: ally }
  if (kind === 'adjacentAllyOrSelf') return { needs, targets: [...self, ...ally] }
  if (kind === 'allAdjacent' || kind === 'normal' || kind === 'any') return { needs, targets: [...foes, ...ally] }
  return { needs, targets: foes }
}

export function request7(battle: Battle, side: Side7, names: Names7, canRun: boolean): Request7 | null {
  const req = requestOf(battle, side)
  if (!req || req.wait || battle.ended) return null
  const me = battle.sides[sideIndex(side)]
  const count = me.active.length
  const team = req.side?.pokemon ?? []
  const bench = team.slice(count).filter((p) => !fainted(p.condition)).map((p) => {
    const mon = me.pokemon.find((m) => m.name === String(slotOfIdent(p.ident)))!
    return { uid: `${side}-${slotOfIdent(p.ident)}`, name: refOf(mon, side, names).name }
  })
  const slots: SlotRequest7[] = []
  for (let pos = 0; pos < count; pos++) {
    const mon = me.active[pos]
    const slot: SlotRequest7 = { pos, who: mon ? refOf(mon, side, names) : null, kind: 'pass', moves: [], canMega: false, canUltra: false, switches: [], trapped: false }
    if (req.forceSwitch) {
      if (req.forceSwitch[pos] && bench.length) Object.assign(slot, { kind: 'switch', switches: bench })
    } else if (req.active?.[pos] && mon && !mon.fainted && !(team[pos] && fainted(team[pos].condition))) {
      const a = req.active[pos]
      slot.kind = 'move'
      slot.canMega = !!a.canMegaEvo
      slot.canUltra = !!a.canUltraBurst
      slot.trapped = !!a.trapped
      slot.switches = a.trapped ? [] : bench
      slot.moves = a.moves.map((rm, i): MoveChoice7 => {
        const m = dex7.moves.get(rm.id)
        const t = targetsOf(battle, side, pos, m.id, rm.target ?? 'self', names)
        const z = a.canZMove?.[i]
        let zMove: MoveChoice7['zMove'] = null
        if (z) {
          const zm = dex7.moves.get(z.move)
          const zt = targetsOf(battle, side, pos, m.id, z.target, names)
          const name = z.move.startsWith('Z-') ? `Z-${names.move(m.id)}` : names.move(zm.id)
          zMove = { id: zm.id, name, needsTarget: zt.needs, targets: zt.targets }
        }
        return {
          index: i + 1, id: m.id, num: m.num, name: names.move(m.id), type: m.type, category: m.category, power: m.basePower,
          accuracy: m.accuracy === true ? 0 : m.accuracy, pp: rm.pp ?? 0, maxPp: rm.maxpp ?? 0, disabled: !!rm.disabled,
          needsTarget: t.needs, targets: t.targets, zMove
        }
      })
    }
    slots.push(slot)
  }
  return { side, slots, canRun }
}

/** Vérifie les choix d'un camp et les écrit pour le simulateur. */
export function choiceString(battle: Battle, request: Request7, choice: unknown): { ok: true; text: string } | { ok: false; error: string } {
  const no = (fr: string, en: string) => ({ ok: false as const, error: tr(fr, en) })
  if (!Array.isArray(choice) || choice.length !== request.slots.length) return no('Il faut un choix par place.', 'One choice per slot is needed.')
  const team = requestOf(battle, request.side)!.side!.pokemon
  const used = new Set<string>()
  let mega = 0
  let zed = 0
  const parts: string[] = []
  for (const [i, slot] of request.slots.entries()) {
    const c = choice[i] as SlotChoice7
    if (!c || typeof c !== 'object') return no('Choix illisible.', 'Unreadable choice.')
    if (slot.kind === 'pass') {
      parts.push('pass')
      continue
    }
    if (c.type === 'pass') {
      // en double, une place reste vide s'il y a moins de remplaçants que de K.O.
      const needed = request.slots.filter((s) => s.kind === 'switch').length
      if (slot.kind !== 'switch' || needed <= slot.switches.length) return no('Cette place doit agir.', 'This slot must act.')
      parts.push('pass')
      continue
    }
    if (c.type === 'switch') {
      if (!slot.switches.some((s) => s.uid === c.uid) || used.has(c.uid)) return no('Changement impossible.', 'Cannot switch.')
      used.add(c.uid)
      parts.push(`switch ${team.findIndex((p) => `${request.side}-${slotOfIdent(p.ident)}` === c.uid) + 1}`)
      continue
    }
    if (c.type !== 'move' || slot.kind !== 'move') return no('Choix impossible.', 'Invalid choice.')
    const move = slot.moves.find((m) => m.index === c.move)
    if (!move || move.disabled) return no('Attaque impossible.', 'This move cannot be used.')
    let needs = move.needsTarget
    let targets = move.targets
    let suffix = ''
    if (c.z) {
      if (!move.zMove || ++zed > 1) return no('Capacité Z impossible.', 'Z-Move not allowed.')
      ;({ needsTarget: needs, targets } = move.zMove)
      suffix = ' zmove'
    } else if (c.mega) {
      if (!slot.canMega || ++mega > 1) return no('Méga-Évolution impossible.', 'Mega Evolution not allowed.')
      suffix = ' mega'
    } else if (c.ultra) {
      if (!slot.canUltra) return no('Ultra-Explosion impossible.', 'Ultra Burst not allowed.')
      suffix = ' ultra'
    }
    if (needs && !targets.some((t) => t.loc === c.target)) return no('Cible à choisir.', 'Choose a target.')
    parts.push(`move ${c.move}${needs ? ` ${c.target}` : ''}${suffix}`)
  }
  return { ok: true, text: parts.join(', ') }
}

// Adversaire de 7e génération. 0 : au hasard. 1 : attaque la plus forte. 2 : K.O., soutien, changement quand c'est
// perdu, capacité Z. La Méga est toujours utilisée. Il voit les fiches en face, jamais le choix de l'adversaire.
import type { MoveChoice7, Side7, SlotChoice7, SlotRequest7 } from '@shared/battle7Types'
import type { AiLevel7 } from '@shared/battle7Ipc'
import { dex7 } from './battle7Data'
import { sideIndex, type SimMon7 } from './battle7Choices'
import { rng7 } from './battle7Random'
import type { Battle7 } from './battle7Session'

/** Dégâts estimés par le simulateur lui-même, sans rien changer au combat. */
export function estimate(src: SimMon7, tgt: SimMon7, moveId: string, zBase?: string): number {
  const battle = src.battle
  const seed = battle.prng.getSeed()
  const randomizer = battle.randomizer
  const lines = battle.log.length
  const item = tgt.item
  if (item && tgt.getItem().isBerry && 'onSourceModifyDamage' in tgt.getItem()) tgt.item = '' as never // baie anti-type : pas mangée pour de faux
  battle.randomizer = (d: number): number => Math.trunc((Math.trunc(d) * 92) / 100)
  try {
    const move = battle.dex.getActiveMove(moveId)
    if (zBase) {
      const base = battle.dex.moves.get(zBase)
      move.category = base.category
      move.basePower = base.zMove?.basePower ?? move.basePower
    }
    move.willCrit = false
    const r = battle.actions.getDamage(src, tgt, move, true)
    const hits = Array.isArray(move.multihit) ? 3 : (move.multihit ?? 1)
    return typeof r === 'number' && r > 0 ? r * hits : 0
  } catch {
    return 0
  } finally {
    tgt.item = item
    battle.randomizer = randomizer
    battle.prng.setSeed(seed)
    battle.log.length = lines
  }
}

const HEALS = new Set(['recover', 'roost', 'softboiled', 'slackoff', 'synthesis', 'moonlight', 'morningsun', 'milkdrink', 'shoreup', 'rest'])

// Intérêt d'une attaque de statut, sur la même échelle que les dégâts (1 = tous les PV d'une cible).
function support(user: SimMon7, foe: SimMon7, id: string): number {
  const m = dex7.moves.get(id)
  const hp = user.hp / user.maxhp
  if (HEALS.has(m.id)) return hp < 0.5 ? 0.8 : 0
  if (m.status) return !foe.status && foe.runStatusImmunity(m.status) && !(m.type !== 'Normal' && !dex7.getImmunity(m.type, foe.getTypes())) ? 0.45 : 0
  if (m.boosts && m.target === 'self') return hp > 0.75 && Object.keys(m.boosts).every((k) => user.boosts[k as 'atk'] < 2) ? 0.4 : 0
  if (m.sideCondition === 'stealthrock') return foe.side.sideConditions.stealthrock ? 0 : 0.35
  if (m.id === 'protect') return user.volatiles.stall ? 0 : 0.08
  if (m.id === 'leechseed') return foe.volatiles.leechseed || foe.hasType('Grass') ? 0 : 0.35
  if (m.id === 'substitute') return hp > 0.6 && !user.volatiles.substitute ? 0.2 : 0
  return 0.05
}

interface Pick { choice: SlotChoice7; score: number; ko: boolean }

/** Meilleure façon d'utiliser cette attaque (cible comprise). */
function rate(game: Battle7, side: Side7, user: SimMon7, move: MoveChoice7, z: boolean, level: AiLevel7): Pick {
  const me = game.battle.sides[sideIndex(side)]
  const zMove = z ? move.zMove! : null
  const info = dex7.moves.get(move.id)
  const needs = zMove ? zMove.needsTarget : move.needsTarget
  const targets = zMove ? zMove.targets : move.targets
  const monAt = (loc: number): SimMon7 => (loc > 0 ? me.foe.active[loc - 1] : me.active[-loc - 1])
  const value = (loc: number): { score: number; ko: boolean } => {
    const t = monAt(loc)
    const ally = loc < 0
    if (info.category === 'Status') return { score: ally ? -1 : support(user, t, move.id), ko: false }
    const dmg = estimate(user, t, zMove ? zMove.id : move.id, zMove ? move.id : undefined)
    const acc = zMove || move.accuracy === 0 ? 1 : move.accuracy / 100
    const ko = dmg >= t.hp
    let score = (Math.min(dmg, t.hp) / t.maxhp) * acc
    if (level === 2 && ko) score += 0.5 * acc + (info.priority > 0 ? 0.3 : 0)
    if (level === 2 && info.priority < 0) score *= 0.8
    return { score: ally ? -score * 1.5 : score, ko: ko && !ally }
  }
  const base = { type: 'move' as const, move: move.index, z: z || undefined }
  if (needs) {
    const all = targets.map((t) => ({ t, ...value(t.loc) })).sort((a, b) => b.score - a.score)
    const best = all[0]
    return best ? { choice: { ...base, target: best.t.loc }, score: best.score, ko: best.ko } : { choice: base, score: -1, ko: false }
  }
  if (info.category === 'Status') {
    const foe = me.foe.active.find((m) => m && !m.fainted)
    return { choice: base, score: foe ? support(user, foe, move.id) : 0, ko: false }
  }
  // attaque de zone (ou de simple) : en simple la liste ne contient que l'adversaire
  const seen = targets.map((t) => value(t.loc))
  return { choice: base, score: seen.reduce((a, v) => a + v.score, 0), ko: seen.some((v) => v.ko) }
}

// Note d'un remplaçant : ce qu'il peut infliger, moins ce qu'il risque de subir.
function matchup(mon: SimMon7, foe: SimMon7): number {
  const best = (a: SimMon7, b: SimMon7): number =>
    Math.max(0, ...a.moveSlots.map((s) => (dex7.moves.get(s.id).category === 'Status' ? 0 : estimate(a, b, s.id)))) / Math.max(1, b.hp)
  return Math.min(1, best(mon, foe)) - Math.min(1.2, best(foe, mon)) + (mon.getStat('spe') > foe.getStat('spe') ? 0.1 : 0)
}

export function aiChoices(game: Battle7, side: Side7, level: AiLevel7 = 1, random = rng7(game.battle.turn * 31 + game.events.length)): SlotChoice7[] | null {
  const request = game.request(side)
  if (!request) return null
  const me = game.battle.sides[sideIndex(side)]
  const foe = me.foe.active.find((m) => m && !m.fainted) ?? me.foe.pokemon.find((m) => !m.fainted)!
  const taken = new Set<string>()
  const mon = (uid: string): SimMon7 => me.pokemon.find((m) => `${side}-${m.name}` === uid)!
  let mega = false
  let zed = false
  const bench = (slot: SlotRequest7): { uid: string; score: number }[] =>
    slot.switches
      .filter((s) => !taken.has(s.uid))
      .map((s) => ({ uid: s.uid, score: level === 0 ? random() : matchup(mon(s.uid), foe) }))
      .sort((a, b) => b.score - a.score)
  const swap = (uid: string): SlotChoice7 => {
    taken.add(uid)
    return { type: 'switch', uid }
  }
  return request.slots.map((slot): SlotChoice7 => {
    if (slot.kind === 'pass') return { type: 'pass' }
    if (slot.kind === 'switch') {
      const next = bench(slot)[0]
      return next ? swap(next.uid) : { type: 'pass' }
    }
    const user = me.active[slot.pos]
    const usable = slot.moves.filter((m) => !m.disabled)
    if (level === 0) {
      const m = usable[Math.floor(random() * usable.length)]
      const target = m.needsTarget ? m.targets[Math.floor(random() * m.targets.length)]?.loc : undefined
      const evolve = slot.canMega && !mega
      mega ||= evolve
      return { type: 'move', move: m.index, target, mega: evolve || undefined }
    }
    const picks = usable.map((m) => rate(game, side, user, m, false, level))
    picks.forEach((p) => (p.score += random() * 0.03))
    let best = picks.sort((a, b) => b.score - a.score)[0]
    // Capacité Z : quand elle met K.O. et pas l'attaque normale, ou (niveau 2) quand elle frappe bien plus fort.
    if (!zed) {
      for (const m of usable.filter((x) => x.zMove && x.category !== 'Status')) {
        const p = rate(game, side, user, m, true, level)
        if ((p.ko && !best.ko) || (level === 2 && !best.ko && p.score > best.score + 0.3)) best = p
      }
    }
    // Changement : plus rien à faire ici et un remplaçant bien mieux placé (pas deux fois de suite).
    if (level === 2 && !best.ko && best.score < 0.25 && user.activeTurns > 0 && slot.switches.length) {
      const next = bench(slot)[0]
      if (next && next.score > matchup(user, foe) + 0.5) return swap(next.uid)
    }
    const choice = best.choice as Extract<SlotChoice7, { type: 'move' }>
    if (choice.z) zed = true
    else if (slot.canMega && !mega) choice.mega = mega = true
    else if (slot.canUltra) choice.ultra = true
    return choice
  })
}

/** Fait jouer un camp par l'ordinateur ; un choix refusé (piège caché...) est retenté au hasard. */
export function aiPlay(game: Battle7, side: Side7, level: AiLevel7 = 1): boolean {
  const first = aiChoices(game, side, level)
  if (first && game.choose(side, first).ok) return true
  for (let i = 0; i < 20; i++) {
    const retry = aiChoices(game, side, 0, rng7(game.events.length * 101 + i))
    if (retry && game.choose(side, retry).ok) return true
  }
  return false
}

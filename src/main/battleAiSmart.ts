import type { SimMon } from './simTypes'
import { gameDex } from './gameData'
import { pickSmart, smartScores, type SmartMove, type SmartState, type StatusRole } from '@shared/smartAi'

// Pont entre Showdown et l'IA « smart » / « perfect » des dresseurs (src/shared/smartAi.ts).
// Les dégâts sont ceux du simulateur (talents, objets, météo, STAB, efficacité), sans coup critique ; la graine du
// hasard est remise après chaque calcul : réfléchir ne change rien au déroulement du combat.

type Roll = 'min' | 'avg'

export function simDamage(src: SimMon, tgt: SimMon, moveId: string, roll: Roll): number {
  const battle = src.battle
  const seed = battle.prng.getSeed()
  const randomizer = battle.randomizer
  battle.randomizer = (d: number): number => Math.trunc((Math.trunc(d) * (roll === 'min' ? 85 : 92)) / 100)
  try {
    const move = battle.dex.getActiveMove(moveId)
    move.willCrit = false
    const r = battle.actions.getDamage(src, tgt, move, true)
    return typeof r === 'number' && r > 0 ? r : 0
  } catch {
    return 0
  } finally {
    battle.randomizer = randomizer
    battle.prng.setSeed(seed)
  }
}

const HEAL = new Set(['moonlight', 'morningsun', 'synthesis', 'rest', 'swallow', 'wish'])
// Talents qui empêchent un statut (le simulateur les applique au moment de poser le statut, pas dans runStatusImmunity).
const ABILITY_BLOCKS: Record<string, string[]> = { slp: ['insomnia', 'vitalspirit'], par: ['limber'], psn: ['immunity'], tox: ['immunity'], brn: ['waterveil'], confusion: ['owntempo'] }
const STATUS_OF: Record<string, StatusRole> = { slp: 'sleep', par: 'par', brn: 'brn', tox: 'tox', psn: 'psn' }

function roleOf(m: ReturnType<typeof gameDex.moves.get>, user: SimMon): StatusRole {
  if (m.status) return STATUS_OF[m.status] ?? 'other'
  if (m.volatileStatus === 'confusion') return 'confuse'
  if (m.volatileStatus === 'leechseed') return 'seed'
  if (m.volatileStatus === 'substitute') return 'sub'
  if (m.heal || HEAL.has(m.id)) return 'heal'
  if (m.sideCondition === 'reflect' || m.sideCondition === 'lightscreen') return 'screen'
  if (m.sideCondition === 'spikes') return 'spikes'
  if (m.weather) return 'weather'
  if (m.id === 'curse') return user.hasType('Ghost') ? 'other' : 'setup'
  if (m.boosts && (m.target === 'self' || m.target === 'allySide' || m.target === 'adjacentAllyOrSelf')) return 'setup'
  if (m.boosts) return 'drop'
  return 'other'
}

// L'attaque de statut n'aurait aucun effet (ou serait une erreur) dans la situation actuelle.
function blocked(m: ReturnType<typeof gameDex.moves.get>, role: StatusRole, user: SimMon, target: SimMon): boolean {
  const tSide = target.side
  const typeImmune = m.ignoreImmunity === false && !target.runImmunity(m.type)
  const hitsTarget = m.target !== 'self' && m.target !== 'allySide' && m.target !== 'adjacentAllyOrSelf'
  if (hitsTarget && target.volatiles.substitute && !m.flags.sound) return true
  switch (role) {
    case 'sleep':
    case 'par':
    case 'brn':
    case 'tox':
    case 'psn':
      return !!target.status || typeImmune || !target.runStatusImmunity(m.status as string) || target.hasAbility(ABILITY_BLOCKS[m.status as string] ?? []) || !!tSide.sideConditions.safeguard
    case 'confuse':
      return !!target.volatiles.confusion || !target.runStatusImmunity('confusion') || target.hasAbility(ABILITY_BLOCKS.confusion) || !!tSide.sideConditions.safeguard
    case 'seed':
      return !!target.volatiles.leechseed || target.hasType('Grass')
    case 'sub':
      return !!user.volatiles.substitute || user.hp <= user.maxhp / 4
    case 'heal':
      return user.hp >= user.maxhp
    case 'screen': {
      const physical = target.getStat('atk') >= target.getStat('spa')
      const wanted = m.sideCondition === (physical ? 'reflect' : 'lightscreen')
      return !wanted || !!user.side.sideConditions[m.sideCondition as string]
    }
    case 'spikes':
      return (tSide.sideConditions.spikes?.layers ?? 0) >= 3 || !tSide.pokemon.some((p) => !p.isActive && !p.fainted)
    case 'weather':
      return user.battle.field.isWeather(m.weather as string)
    case 'setup':
      return Object.keys(m.boosts ?? { atk: 1 }).every((k) => (user.boosts[k as keyof typeof user.boosts] ?? 0) >= 2)
    case 'drop':
      return target.hasAbility(['clearbody', 'whitesmoke']) || Object.keys(m.boosts ?? {}).every((k) => (target.boosts[k as keyof typeof target.boosts] ?? 0) <= -2)
    default:
      return false
  }
}

function smartMove(user: SimMon, target: SimMon, id: string, usable: boolean): SmartMove {
  const m = gameDex.moves.get(id)
  const accuracy = m.accuracy === true ? 100 : m.accuracy
  if (m.category === 'Status') {
    const role = roleOf(m, user)
    return { usable, attack: false, minDmg: 0, avgDmg: 0, accuracy, priority: m.priority, role, blocked: blocked(m, role, user, target) }
  }
  const sun = user.battle.field.isWeather('sunnyday')
  return {
    usable,
    attack: true,
    minDmg: simDamage(user, target, m.id, 'min'),
    avgDmg: simDamage(user, target, m.id, 'avg'),
    accuracy,
    priority: m.priority,
    selfKo: !!m.selfdestruct,
    recharge: m.self?.volatileStatus === 'mustrecharge',
    charge: !!m.flags.charge && !(m.id === 'solarbeam' && sun)
  }
}

// Situation vue par l'IA ; `perfect` (Hardcore) lit aussi la menace : les meilleurs dégâts du joueur contre elle.
export function smartState(user: SimMon, target: SimMon, perfect: boolean): SmartState {
  let threatMin: number | null = null
  let threatAvg: number | null = null
  if (perfect) {
    threatMin = 0
    threatAvg = 0
    for (const s of target.moveSlots) {
      if (s.pp <= 0 || s.disabled) continue
      threatMin = Math.max(threatMin, simDamage(target, user, s.id, 'min'))
      threatAvg = Math.max(threatAvg, simDamage(target, user, s.id, 'avg'))
    }
  }
  return {
    foeHp: user.hp,
    foeMaxHp: user.maxhp,
    targetHp: target.hp,
    targetMaxHp: target.maxhp,
    foeFaster: user.getActionSpeed() > target.getActionSpeed(),
    targetPhysical: target.getStat('atk') >= target.getStat('spa'),
    threatMin,
    threatAvg
  }
}

// Choix de l'attaque (indice dans `ids`) et sa note ; index -1 = rien de jouable.
export function smartChoice(user: SimMon, target: SimMon, ids: string[], usable: boolean[], perfect: boolean, rng: () => number = Math.random): { index: number; score: number } {
  const moves = ids.map((id, i) => smartMove(user, target, id, usable[i]))
  const state = smartState(user, target, perfect)
  const index = pickSmart(moves, state, rng)
  return { index, score: index >= 0 ? smartScores(moves, state)[index] : -1 }
}

// Changement de monstre (src/shared/trainerAi.ts) : le joueur met-il le monstre actif K.O. ce tour en frappant le premier,
// et quelle part de ses PV max retirerait-il à chaque monstre du banc (même ordre que buildFoeContext) ?
export function switchThreat(foeSide: SimMon['side'], mine: SimMon['side']): { threatened: boolean; benchTaken: number[] } {
  const act = foeSide.active[0]
  const me = mine.active[0]
  if (!act || !me || me.fainted) return { threatened: false, benchTaken: [] }
  const best = (tgt: SimMon, roll: Roll): number => Math.max(0, ...me.moveSlots.filter((s) => s.pp > 0 && !s.disabled).map((s) => simDamage(me, tgt, s.id, roll)))
  const threatened = best(act, 'min') >= act.hp && me.getActionSpeed() >= act.getActionSpeed()
  const bench = foeSide.pokemon.filter((p) => !p.isActive && !p.fainted && p.hp > 0)
  return { threatened, benchTaken: bench.map((p) => best(p, 'avg') / Math.max(1, p.maxhp)) }
}

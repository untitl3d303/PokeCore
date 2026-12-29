import type { Side } from '@pkmn/sim'
import type { SimMon } from './simTypes'
import type { AiData } from '@shared/battleAiData'
import { aiScores, chooseMove, type AiBattler, type AiContext } from '@shared/battleAiVm'
import { gameDex, gbaDex, rulesGen, ULTRA_GEN } from './gameData'
import { TYPE_ID, typeId } from './aiShowdown'
import { withModernMoves } from './battleAiModern'

// Pont entre l'état d'un combat Showdown et l'interpréteur d'IA de la ROM (shared/battleAiVm.ts).
// Les valeurs de type / talent / attaque sont celles du jeu (les numéros de Showdown sont les mêmes en 3e génération).
const STATUS1: Record<string, number> = { slp: 1, psn: 0x8, brn: 0x10, frz: 0x20, par: 0x40, tox: 0x80 }
// statuts « volatiles » de Showdown -> bits des mots d'état du jeu (STATUS2 / STATUS3) ; ceux qui manquent comptent comme absents
const STATUS2: Record<string, number> = {
  confusion: 1, flinch: 0x8, partiallytrapped: 0x2000, attract: 0x10000, focusenergy: 0x100000, mustrecharge: 0x400000, substitute: 0x1000000,
  destinybond: 0x2000000, trapped: 0x4000000, nightmare: 0x8000000, curse: 0x10000000, foresight: 0x20000000, torment: 0x80000000
}
const STATUS3: Record<string, number> = { leechseed: 0x4, perishsong: 0x20, minimize: 0x100, charge: 0x200, ingrain: 0x400, yawn: 0x800, imprison: 0x2000, grudge: 0x4000 }
const SIDE: Record<string, number> = { reflect: 1, lightscreen: 2, spikes: 4, mist: 0x20 } // SIDE_STATUS_* : valeurs à vérifier sur la ROM

const num = (name: string): number => {
  const m = gameDex.moves.get(name)
  return m.exists ? m.num : 0
}

function mask(map: Record<string, number>, has: (id: string) => boolean): number {
  let v = 0
  for (const [id, bit] of Object.entries(map)) if (has(id)) v |= bit
  return v
}

function battler(p: SimMon, side: Side): AiBattler {
  const boosts = p.boosts
  const alive = side.pokemon.filter((x) => !x.fainted && !x.isActive)
  return {
    hp: p.hp,
    maxHp: p.maxhp,
    level: p.level,
    types: p.getTypes().map((t) => typeId(t) ?? 0),
    ability: gameDex.abilities.get(p.ability).num,
    status1: p.status ? (STATUS1[p.status] ?? 0) : 0,
    status2: mask(STATUS2, (id) => !!p.volatiles[id]),
    status3: mask(STATUS3, (id) => !!p.volatiles[id]),
    stages: [6, 6 + boosts.atk, 6 + boosts.def, 6 + boosts.spe, 6 + boosts.spa, 6 + boosts.spd, 6 + boosts.accuracy, 6 + boosts.evasion],
    moves: p.moveSlots.map((s) => num(s.id)),
    lastMove: p.lastMove ? num(p.lastMove.id) : 0,
    holdEffect: 0, // effets des objets tenus : pas encore reconstitués
    gender: p.gender === 'M' ? 0 : p.gender === 'F' ? 0xfe : 0xff,
    firstTurn: p.activeTurns <= 1,
    stockpile: p.volatiles.stockpile?.layers ?? 0,
    protectUses: p.volatiles.stall?.counter ?? 0,
    taunted: !!p.volatiles.taunt,
    anyDisabled: p.moveSlots.some((s) => s.disabled),
    anyEncored: !!p.volatiles.encore,
    currMoveDisabled: false,
    usedItem: 0,
    speed: p.getStat('spe'),
    alive: alive.length,
    partyStatus1: alive.filter((x) => x.status).map((x) => STATUS1[x.status] ?? 0)
  }
}

// Efficacité à l'échelle du jeu : x0 = 0, x1/4 = 10, x1/2 = 20, x1 = 40, x2 = 80, x4 = 160 (table des types de Showdown).
function effectivenessOf(ai: AiData, moveType: number, target: AiBattler): number {
  let mult = 40
  const rows = [...ai.types, ...ai.typesIgnoreGhost]
  for (const t of target.types) {
    const row = rows.find((x) => x[0] === moveType && x[1] === t)
    if (row) mult = (mult * row[2]) / 10
  }
  return Math.round(mult)
}

const byGen = new Map<number, Map<number, { category: string }>>()
function moveByNum(n: number): { category: string } | undefined {
  const gen = rulesGen() === ULTRA_GEN ? ULTRA_GEN : 3 // physique ou spéciale : par attaque en 7e, par type avant
  let byNum = byGen.get(gen)
  if (!byNum) byGen.set(gen, (byNum = new Map((gen === ULTRA_GEN ? gameDex : gbaDex).moves.all().map((m) => [m.num, m]))))
  return byNum.get(n)
}

// Dégâts estimés (formule de la 3e génération, hasard simulé 93 à 100 %). Reconstitution : sans talents ni objets.
function estimateDamage(ai: AiData, user: SimMon, target: SimMon, moveNum: number, eff: number, rng: number): number {
  const mv = ai.moves[moveNum]
  if (!mv || mv.power < 2) return 0
  const dm = moveByNum(moveNum)
  const special = dm?.category === 'Special'
  const atk = user.getStat(special ? 'spa' : 'atk')
  const def = Math.max(1, target.getStat(special ? 'spd' : 'def'))
  let dmg = Math.floor(Math.floor(((2 * user.level) / 5 + 2) * mv.power * atk / def) / 50) + 2
  if (user.status === 'brn' && !special) dmg = Math.floor(dmg / 2)
  const typeName = mv.type === 18 ? 'Fairy' : Object.keys(TYPE_ID).find((k) => TYPE_ID[k] === mv.type)
  if (typeName && user.getTypes().includes(typeName as never)) dmg = Math.floor(dmg * 1.5)
  dmg = Math.floor((dmg * eff) / 40)
  return Math.floor((dmg * rng) / 100)
}

export interface AiSetup {
  data: AiData
  flags: number // drapeaux d'IA (un bit par script de la ROM)
}

// Choisit l'attaque du monstre `user` (index dans ses cases d'attaque) ; -1 si l'IA ne trouve rien (on joue alors au hasard).
export function chooseAiMove(setup: AiSetup, user: SimMon, userSide: Side, target: SimMon, targetSide: Side, usable: boolean[], turn: number, random: () => number = Math.random): number {
  const data = withModernMoves(setup.data) // attaques 355 et plus : case fabriquée (battleAiModern)
  const u = battler(user, userSide)
  const t = battler(target, targetSide)
  const rngs = u.moves.map(() => 93 + Math.floor(random() * 8))
  const idx = (m: number): number => u.moves.indexOf(m)
  const effOf = (m: number): number => (data.moves[m]?.power === 0 ? 40 : effectivenessOf(data, data.moves[m]?.type ?? 0, t))
  const ctx: AiContext = {
    user: u,
    target: t,
    userSide: mask(SIDE, (id) => !!userSide.sideConditions[id]),
    targetSide: mask(SIDE, (id) => !!targetSide.sideConditions[id]),
    turn,
    weather: ({ sunnyday: 0, raindance: 1, sandstorm: 2, hail: 3 } as Record<string, number>)[user.battle.field.weather] ?? null,
    double: false,
    random: () => Math.floor(random() * 256),
    damage: (m) => estimateDamage(data, user, target, m, effOf(m), rngs[Math.max(0, idx(m))] ?? 100),
    effectiveness: effOf,
    usable
  }
  return chooseMove(aiScores(data, setup.flags, ctx), random)
}

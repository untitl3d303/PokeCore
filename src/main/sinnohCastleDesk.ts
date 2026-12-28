// Comptoir du Castel de Combat côté jeu. L'écran demande (entrer, acheter, passer, combattre) ; le jeu vérifie, paie
// et écrit la partie à chaque pas. Seul le moteur donne une victoire ; la vraie équipe n'est jamais touchée.
import type { Battle } from '@pkmn/sim'
import { castleBlank, castleEarned, castleRun, CASTLE_COST, CASTLE_MAX, CASTLE_PASS, CASTLE_PASS_ROUND, CASTLE_START, type CastleBought, type CastleBuy, type CastleFight, type CastleMine, type CastleOpen, type CastleState, type DsCastleAsk, type DsCastleSave } from '@shared/sinnohCastle'
import { dsBattleNumber, dsBrainAt, dsFightEnd, dsFightStart, dsFrontier, dsFrontierLoad, dsStart, dsStreak, dsTowerFoeNumber, type DsFrontierMode, type DsFrontierRun } from '@shared/sinnohFrontier'
import type { DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import { itemFromDs } from '@shared/sinnohItems'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import { itemLabel } from './bagUse'
import { markSeen } from './captureSave'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { readDsCastle } from './nds/gen4/gen4CastleData'
import { readDsFactory } from './nds/gen4/gen4FactoryData'
import { readDsFrontier } from './nds/gen4/gen4FrontierData'
import { engineText } from './nds/gen4/gen4ScriptText'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import { commitSave, loadSave, writeSave } from './saveStore'
import { castleAfter, castleFoes, castleMaxPp, castleMine, castleTrainers } from './sinnohCastleTeam'
import { monView } from './sinnohFactoryDesk'
import type { DsTowerFight } from './sinnohFrontierRun'
import { dsMonRefusal, dsTeamRefusal } from './sinnohFrontierRules'
import { heldFromDs } from './sinnohTrainers'
import { platinumRom } from './sinnohData'

async function write(save: SaveData, location: SaveLocation | null): Promise<void> {
  await writeSave(save)
  await commitSave(location)
}

const castleOf = (save: SaveData): DsFrontierRun | null => (save.dsFrontier?.run?.castle ? save.dsFrontier.run : null)
// Le Solo et le Duo ont chacun leurs points et leurs rangs (supposé)
const points = (save: SaveData, mode: DsFrontierMode): DsCastleSave => (dsFrontier(save)[mode === 'double' ? 'castleDouble' : 'castle'] ??= { cp: 0, ranks: [1, 1, 1] })

/** Au record de victoires, les points en main sont notés avec lui. */
function keepBest(save: SaveData, mode: DsFrontierMode): void {
  const s = dsStreak(save, 'castle', mode)
  if (s.current >= s.record) points(save, mode).best = points(save, mode).cp
}

let earned = 0 // points du dernier combat gagné

async function ready() {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = castleOf(save)
  if (!rom || !run || run.phase !== 'ready') return null
  if (dsTeamRefusal(save.party, run.picks, 'single', readDsFrontier(rom).banned)) return null
  return { rom, save, run, castle: run.castle!, purse: points(save, run.mode), data: readDsFrontier(rom), tables: readDsCastle(rom) }
}

async function open(location: SaveLocation | null): Promise<CastleOpen | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  // on parle au comptoir : un combat jamais fini est une défaite, une série en attente passe au repos
  if (save.dsFrontier?.run && save.dsFrontier.run.phase !== 'rest') {
    dsFrontierLoad(save)
    await write(save, location)
  }
  const data = readDsCastle(rom)
  const run = save.dsFrontier?.run
  const text = (b: string[]): string[] => b.map(engineText)
  return { counter: text(data.counter), scene: text(data.scene), self: text(data.self), foe: text(data.foe), running: run ? (run.building === 'castle' ? 'here' : 'other') : null, player: save.trainerName }
}

async function excluded(): Promise<number[]> {
  const rom = await platinumRom()
  const { party } = await loadSave()
  if (!rom) return party.map((_, i) => i)
  const banned = readDsFrontier(rom).banned
  return party.flatMap((m, i) => (dsMonRefusal(m, banned) ? [i] : []))
}

// Solo et Duo : trois créatures dans les deux cas
async function enter(slots: number[], double: boolean, location: SaveLocation | null): Promise<boolean> {
  const rom = await platinumRom()
  const save = await loadSave()
  if (!rom || !Array.isArray(slots)) return false
  const picks = slots.flatMap((i) => (save.party[i] ? [save.party[i].uid] : []))
  if (dsTeamRefusal(save.party, picks, 'single', readDsFrontier(rom).banned)) return false
  const mode: DsFrontierMode = double ? 'double' : 'single'
  const fresh = dsStreak(save, 'castle', mode).current === 0
  const run = dsStart(save, 'castle', mode, picks, Math.floor(Math.random() * 0x100000000))
  if (!run) return false
  run.castle = castleRun()
  const purse = points(save, mode)
  // une série perdue ou abandonnée : points et rangs repartent de zéro
  if (fresh) Object.assign(purse, { cp: 0, ranks: [1, 1, 1] })
  purse.cp = Math.min(CASTLE_MAX, purse.cp + CASTLE_START)
  await write(save, location)
  return true
}

type Ready = NonNullable<Awaited<ReturnType<typeof ready>>>

const itemName = async (id: number): Promise<string> => itemLabel(`item:${itemFromDs(id)}`, await loadGameNames())

/** Objets proposés au rang actuel (aucun objet au premier rang). */
const offered = (r: Ready, berry: boolean): { ids: number[]; prices: number[] } => {
  const rank = r.purse.ranks[1]
  const t = r.tables
  const n = berry ? t.berriesByRank[rank - 1] : rank > 1 ? t.itemsByRank[rank - 1] : 0
  return { ids: (berry ? t.berries : t.items).slice(0, n), prices: (berry ? t.berryPrices : t.itemPrices).slice(0, n) }
}

async function state(): Promise<CastleState | null> {
  const r = await ready()
  if (!r) return null
  const { rom, run, castle, purse, tables } = r
  const names = await loadGameNames()
  const types = readDsFactory(rom).types
  const sheet = (m: StoredMon) => {
    const v = monView(rom, names, m, types)
    const s = computeStats(m)!
    return { v, sheet: { item: v.item, nature: v.nature, ability: v.ability, stats: [s.atk, s.def, s.spa, s.spd, s.spe] }, maxHp: s.hp }
  }
  const movesOf = (m: StoredMon): CastleMine['moves'] => {
    const max = castleMaxPp(m)
    return monView(rom, names, m, types).moves.map((mv, k) => ({ name: mv.name, pp: m.pp?.[k] ?? max[k], max: max[k] }))
  }
  const mine = castleMine(rom, run, r.save.party).map((m): CastleMine => {
    const s = sheet(m)
    return { name: s.v.name, level: m.level, hp: m.currentHp, maxHp: s.maxHp, moves: movesOf(m), ...s.sheet }
  })
  const foes = castleFoes(rom, r.data, run, r.save.party).foes.map((m, i) => {
    const s = sheet(m)
    const known = castle.known[i]
    return { name: known.id ? s.v.name : null, level: m.level, adj: castle.adj[i], sheet: known.stats ? s.sheet : null, moves: known.moves ? movesOf(m) : null }
  })
  const list = async (berry: boolean): Promise<{ name: string; price: number }[]> => {
    const o = offered(r, berry)
    return Promise.all(o.ids.map(async (id, i) => ({ name: await itemName(id), price: o.prices[i] })))
  }
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  return {
    inSeries: run.battle + 1,
    brain,
    canPass: run.round >= CASTLE_PASS_ROUND && brain === null,
    cp: purse.cp,
    ranks: [...purse.ranks],
    mine,
    foes,
    berries: await list(true),
    items: await list(false),
    heal: tables.heal,
    rankCosts: purse.ranks.map((rank, i) => tables.rankCosts[i][rank] ?? 0)
  }
}

/** Applique un achat sur la série ; rend son prix, ou pourquoi il est refusé. Ne paie rien lui-même. */
function purchase(r: Ready, buy: CastleBuy): number | Exclude<CastleBought, { ok: true }>['why'] {
  const { run, castle, purse, tables } = r
  const slot = 'slot' in buy ? buy.slot : 0
  if (![0, 1, 2].includes(slot)) return 'none'
  const pay = (cost: number, apply: () => void): number | 'cp' => {
    if (purse.cp < cost) return 'cp'
    apply()
    return cost
  }
  if (buy.what === 'rank') {
    const cost = tables.rankCosts[buy.rank]?.[purse.ranks[buy.rank]]
    if (!cost) return 'limit'
    return pay(cost, () => purse.ranks[buy.rank]++)
  }
  if (buy.what === 'heal') {
    if (purse.ranks[0] < buy.kind + 1) return 'rank'
    const m = castleMine(r.rom, run, r.save.party)[slot]
    const hp = buy.kind !== 1 && m.currentHp < computeStats(m)!.hp
    const pp = buy.kind !== 0 && castleMaxPp(m).some((max, k) => (m.pp?.[k] ?? max) < max)
    if (!hp && !pp) return 'none'
    return pay(tables.heal[buy.kind], () => {
      if (hp) castle.mons[slot].hp = null
      if (pp) castle.mons[slot].pp = null
    })
  }
  if (buy.what === 'rent') {
    if (!buy.berry && purse.ranks[1] < 2) return 'rank'
    const o = offered(r, buy.berry)
    const id = o.ids[buy.index]
    if (id === undefined) return 'none'
    if (castle.mons[slot].item && !buy.swap) return 'held'
    return pay(o.prices[buy.index], () => (castle.mons[slot].item = heldFromDs(id) ?? `item:${itemFromDs(id)}`))
  }
  if (buy.what === 'level') {
    const next = castle.adj[slot] + buy.step
    if (next < -1 || next > 1) return 'limit'
    return pay(buy.step > 0 ? CASTLE_COST.up : CASTLE_COST.down, () => (castle.adj[slot] = next))
  }
  if (buy.what === 'moves' && purse.ranks[2] < 2) return 'rank'
  const key = buy.what === 'identity' ? 'id' : buy.what
  if (castle.known[slot][key]) return 'none'
  return pay(buy.what === 'identity' ? CASTLE_COST.identity : buy.what === 'stats' ? CASTLE_COST.stats : CASTLE_COST.moves, () => (castle.known[slot][key] = true))
}

async function buy(want: CastleBuy, location: SaveLocation | null): Promise<CastleBought> {
  const r = await ready()
  if (!r || !want) return { ok: false, why: 'none' }
  const cost = purchase(r, want)
  if (typeof cost !== 'number') return { ok: false, why: cost }
  r.purse.cp -= cost
  await write(r.save, location)
  return { ok: true }
}

async function pass(location: SaveLocation | null): Promise<DsTowerResultView | null> {
  const r = await ready()
  if (!r || r.run.round < CASTLE_PASS_ROUND || r.purse.cp < CASTLE_PASS || dsBrainAt(r.run.building, r.run.mode, r.run.round, r.run.battle) !== null) return null
  if (!dsFightStart(r.save)) return null
  r.purse.cp -= CASTLE_PASS
  Object.assign(r.castle, castleBlank())
  const end = dsFightEnd(r.save, true, r.tables.points)
  keepBest(r.save, r.run.mode)
  await write(r.save, location)
  return end
}

async function announce(): Promise<CastleFight | null> {
  const r = await ready()
  if (!r) return null
  const trainer = castleTrainers(r.data, r.run.seed, r.run.round, r.run.mode)[r.run.battle]
  const brain = dsBrainAt(r.run.building, r.run.mode, r.run.round, r.run.battle)
  const scene = r.tables.scene.map(engineText)
  return {
    id: SINNOH_TRAINER + dsTowerFoeNumber(r.data.trainers[trainer].cls),
    brain,
    intro: brain === null ? engineText(r.data.messages[trainer * 3]) : scene[brain ? 53 : 54],
    win: engineText(r.data.messages[trainer * 3 + 1]),
    lose: engineText(r.data.messages[trainer * 3 + 2])
  }
}

export interface CastleBattle extends DsTowerFight {
  opening: (battle: Battle, foes: StoredMon[]) => void
  /** À la fin : note l'état des copies et paie les points du château si le combat est gagné. */
  report: () => (run: DsFrontierRun, save: SaveData, won: boolean) => void
}

/** Combat suivant, noté « en cours » sur le disque avant d'être rendu ; null s'il ne peut pas commencer. */
export async function castleFight(location: SaveLocation | null = null): Promise<CastleBattle | null> {
  const r = await ready()
  if (!r) return null
  const { rom, save, run, data } = r
  const mine = castleMine(rom, run, save.party)
  const { trainer, foes } = castleFoes(rom, data, run, save.party)
  if (mine.length !== 3 || !foes.length || !dsFightStart(save)) return null
  const cls = data.trainers[trainer].cls
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  const raised = run.castle!.adj.filter((a) => a > 0).length
  let engine: Battle | null = null
  for (const m of foes) markSeen(save, m.species, m)
  earned = 0
  await write(save, location)
  return {
    number: dsBattleNumber(run),
    brain,
    team: mine,
    foe: {
      trainer,
      name: data.names[trainer],
      cls,
      clsName: (trainerClassNames(rom)[cls] ?? '').replace(/\{[^}]*\}/g, '').trim(),
      foes,
      prize: 0,
      ai: brain !== null ? 7 : run.round < 2 ? 0 : run.round < 4 ? 1 : 7,
      items: [],
      double: run.mode === 'double',
      intro: data.messages[trainer * 3],
      winText: data.messages[trainer * 3 + 1],
      loseText: data.messages[trainer * 3 + 2]
    },
    opening: (battle) => (engine = battle),
    report: () => {
      const after = engine ? castleAfter(engine, mine, raised) : null
      return (now, later, won) => {
        if (!now.castle || !after) return
        now.castle.mons = after.mons
        Object.assign(now.castle, castleBlank())
        if (!won) return
        earned = castleEarned(after.result)
        const purse = points(later, run.mode)
        purse.cp = Math.min(CASTLE_MAX, purse.cp + earned)
        keepBest(later, run.mode)
      }
    }
  }
}

export async function dsCastleCall(req: DsCastleAsk, location: SaveLocation | null = null): Promise<unknown> {
  switch (req.op) {
    case 'castleopen': return open(location)
    case 'castleexcluded': return excluded()
    case 'castleenter': return enter(req.slots, req.double === true, location)
    case 'castlestate': return state()
    case 'castlebuy': return buy(req.buy, location)
    case 'castlepass': return pass(location)
    case 'castlefight': return announce()
    case 'castleearned': return earned
  }
}

export const isCastleAsk = (req: { op: string }): req is DsCastleAsk => req.op.startsWith('castle')

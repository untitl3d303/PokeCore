// Le comptoir de la Tour de Combat côté jeu : répond aux questions de l'écran (shared/sinnohFrontierFlow), prépare
// le combat de dresseur et prend son résultat du moteur seul. La partie et les règles restent ici.
import { dsBrainAt, dsFrontierLoad, dsTowerClassOf, dsTowerFoeNumber, DS_TEAM, type DsFightEnd, type DsFrontierMode } from '@shared/sinnohFrontier'
import type { DsTowerAsk, DsTowerNext, DsTowerOpen } from '@shared/sinnohFrontierFlow'
import { SINNOH_TRAINER, sinnohTrainerId } from '@shared/sinnohFlags'
import type { SaveLocation, StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import { dsFactoryCall, factoryFight, isFactoryAsk } from './sinnohFactoryDesk'
import { dsBpCall } from './sinnohFrontierBp'
import { dsHallCall, hallBattle, isHallAsk } from './sinnohHallDesk'
import { readDsFrontier } from './nds/gen4/gen4FrontierData'
import { engineText } from './nds/gen4/gen4ScriptText'
import { arcadeFight, dsArcadeCall, isArcadeAsk } from './sinnohArcadeDesk'
import { castleFight, dsCastleCall, isCastleAsk } from './sinnohCastleDesk'
import { dsRecordsCall, isRecordsAsk } from './sinnohRecords'
import type { PartyResult } from '@shared/battle'
import type { Battle } from '@pkmn/sim'
import { dsMonRefusal, dsTeamRefusal } from './sinnohFrontierRules'
import { dsTowerAbandon, dsTowerEnter, dsTowerFight, dsTowerRest, dsTowerResult, dsTowerResume, type DsTowerFight } from './sinnohFrontierRun'
import { frontierFoes } from './sinnohFrontierTeam'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

// Questions du script du comptoir (rang de la fonction dans la ROM)
const ENOUGH = 1
const DUPLICATES = 32
const MODE = 43
const SLOT = 53
const MODES: DsFrontierMode[] = ['single', 'double', 'multi']

// Choix en cours au comptoir ; rien n'est inscrit avant la dernière question
let mode: DsFrontierMode = 'single'
let picks: string[] = []
let last: Promise<DsFightEnd | null> = Promise.resolve(null)
// Combat en cours : l'écran peut demander deux fois le même démarrage (React relance l'effet en développement)
let pending: { id: number; battle: DsTowerBattle } | null = null

async function banned(): Promise<number[]> {
  const rom = await platinumRom()
  return rom ? readDsFrontier(rom).banned : []
}

/** Assez de créatures différentes (espèce et objet) pour ce mode ? */
function enough(party: StoredMon[], size: number, out: readonly number[]): boolean {
  const species = new Set<number>()
  const items = new Set<string>()
  for (const m of party) {
    const num = gameDex.species.get(m.species).num
    if (dsMonRefusal(m, out) || species.has(num) || (m.heldItem && items.has(m.heldItem))) continue
    species.add(num)
    if (m.heldItem) items.add(m.heldItem)
  }
  return species.size >= size
}

async function open(location: SaveLocation | null): Promise<DsTowerOpen | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  // « en combat » alors qu'on parle au comptoir : le combat n'a jamais fini, c'est une défaite
  if (save.dsFrontier?.run?.phase === 'fighting') {
    dsFrontierLoad(save)
    await writeSave(save)
  } else if (save.dsFrontier?.run?.phase === 'ready') await dsTowerRest(location)
  picks = []
  pending = null
  last = Promise.resolve(null)
  const data = readDsFrontier(rom)
  const run = (await loadSave()).dsFrontier?.run
  return {
    texts: { counter: data.counter.map(engineText), room: data.room.map(engineText) },
    running: run?.building === 'tower',
    player: save.trainerName,
    rival: save.intro?.rivalName ?? ''
  }
}

async function next(): Promise<DsTowerNext | null> {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = save.dsFrontier?.run
  if (!rom || !run || run.phase !== 'ready' || dsTeamRefusal(save.party, run.picks, run.mode, await banned())) return null
  const [foe] = frontierFoes(rom, run.mode, run.seed, run.round, run.battle)
  return {
    id: SINNOH_TRAINER + dsTowerFoeNumber(foe.cls),
    inSeries: run.battle + 1,
    brain: dsBrainAt(run.building, run.mode, run.round, run.battle),
    intro: engineText(foe.intro),
    win: engineText(foe.winText),
    lose: engineText(foe.loseText)
  }
}

async function func(f: number, arg: number): Promise<number> {
  const save = await loadSave()
  if (f === ENOUGH) return enough(save.party, arg || DS_TEAM[mode], await banned()) ? 1 : 0
  if (f === DUPLICATES) {
    const why = dsTeamRefusal(save.party, picks, mode, await banned())
    return why === 'species' ? 1 : why === 'item' ? 2 : 0
  }
  if (f === MODE) return MODES.indexOf(mode)
  if (f === SLOT) return Math.max(0, save.party.findIndex((m) => m.uid === picks[arg]))
  return 0 // records, club de liaison, tirages : rien à répondre ici
}

export async function dsTowerCall(req: DsTowerAsk, location: SaveLocation | null = null): Promise<unknown> {
  if (isFactoryAsk(req)) {
    if (req.op === 'factoryopen') [pending, last] = [null, Promise.resolve(null)]
    return dsFactoryCall(req, location)
  }
  if (isHallAsk(req)) {
    if (req.op === 'hallopen') [pending, last] = [null, Promise.resolve(null)]
    return dsHallCall(req, location)
  }
  if (isRecordsAsk(req)) return dsRecordsCall(req)
  if (isCastleAsk(req)) {
    if (req.op === 'castleopen') [pending, last] = [null, Promise.resolve(null)]
    return dsCastleCall(req, location)
  }
  if (isArcadeAsk(req)) {
    if (req.op === 'arcadeopen') [pending, last] = [null, Promise.resolve(null)]
    return dsArcadeCall(req, location)
  }
  switch (req.op) {
    case 'open': return open(location)
    case 'mode': {
      // Solo et Duo ; Multi, liaison et Wi-Fi : sortie polie
      if (req.mode !== 0 && req.mode !== 1) return 0
      mode = MODES[req.mode]
      return 1
    }
    case 'func': return func(req.func, req.arg)
    case 'excluded': {
      const out = await banned()
      return (await loadSave()).party.flatMap((m, i) => (dsMonRefusal(m, out) ? [i] : []))
    }
    case 'picked': {
      const { party } = await loadSave()
      picks = req.slots.flatMap((i) => (party[i] ? [party[i].uid] : []))
      return picks.length === DS_TEAM[mode] ? 1 : 0
    }
    case 'banseen': {
      const seen = new Set((await loadSave()).dex.seen)
      return (await banned()).filter((n) => seen.has(n))
    }
    case 'enter': return (await dsTowerEnter(mode, picks, location)) === null
    case 'next': return next()
    case 'result': {
      const end = await last
      return end && { ...end }
    }
    case 'rest': return dsTowerRest(location)
    case 'resume': return dsTowerResume(location)
    case 'abandon': return dsTowerAbandon(location)
    default: return dsBpCall(req)
  }
}

export interface DsTowerBattle {
  setup: DsTowerFight['foe']
  team: StoredMon[]
  /** Résultat du moteur : seul « win » est une victoire. */
  end: (result: string, party?: PartyResult[]) => void
  /** Arcade : effet de la roulette posé au départ du combat. */
  opening?: (battle: Battle, foes: StoredMon[]) => void
}

/** Numéro de dresseur de la zone : le combat commence pour de bon ; null = dresseur ordinaire. */
export async function dsTowerBattle(id: number, rate?: (species: string) => number | undefined): Promise<DsTowerBattle | 'refused' | null> {
  const n = sinnohTrainerId(id)
  if (n === null || dsTowerClassOf(n) === undefined) return null
  if (pending?.id === id && (await loadSave()).dsFrontier?.run?.phase === 'fighting') return pending.battle
  // le numéro de dresseur sert aux deux bâtiments : la série en cours dit lequel
  const building = (await loadSave()).dsFrontier?.run?.building
  const arcade = building === 'arcade' ? await arcadeFight() : null
  const castle = building === 'castle' ? await castleFight() : null
  const fight = building === 'castle' ? castle : building === 'arcade' ? arcade : building === 'hall' ? await hallBattle() : building === 'factory' ? await factoryFight() : await dsTowerFight(null, rate)
  if (!fight) return 'refused'
  last = Promise.resolve(null)
  const battle: DsTowerBattle = {
    setup: fight.foe,
    team: fight.team,
    opening: arcade?.opening ?? castle?.opening,
    end: (result, party) => {
      pending = null
      last = dsTowerResult(result === 'win', null, arcade?.report(party ?? []) ?? castle?.report())
    }
  }
  pending = { id, battle }
  return battle
}


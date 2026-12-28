// Comptoir de l'Arcade de Combat côté jeu. L'écran n'envoie que la case où le joueur arrête la roulette ; le jeu
// garde tout sur le disque à chaque pas, et seul le moteur (ou la case « combat évité ») donne une victoire.
import type { Battle } from '@pkmn/sim'
import { arcadeForm, arcadeGrid, arcadeRun, ARCADE_CELLS, ARCADE_POINTS, ARCADE_SPEED, ARCADE_TICK, FX, type ArcadeFight, type ArcadeNotice, type ArcadeOpen, type ArcadeSide, type ArcadeState, type DsArcadeAsk } from '@shared/sinnohArcade'
import { DS_POINTS_MAX, dsBattleNumber, dsBrainAt, dsFightEnd, dsFightStart, dsFrontier, dsFrontierLoad, dsStart, dsTowerFoeNumber, type DsFrontierRun } from '@shared/sinnohFrontier'
import { dsFill, type DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import { itemFromDs } from '@shared/sinnohItems'
import type { PartyResult } from '@shared/battle'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import { itemLabel } from './bagUse'
import { markSeen } from './captureSave'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { readDsArcade } from './nds/gen4/gen4ArcadeData'
import { arcadeArt } from './nds/gen4/gen4ArcadeGfx'
import { readDsFrontier } from './nds/gen4/gen4FrontierData'
import { engineText } from './nds/gen4/gen4ScriptText'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import { arcadeApply, arcadeItemsLeft, arcadeOpening, arcadeSides, arcadeSwap, arcadeTrainers, ARCADE_SALT } from './sinnohArcadeTeam'
import { dsMonRefusal, dsTeamRefusal } from './sinnohFrontierRules'
import type { DsTowerFight } from './sinnohFrontierRun'
import { roller } from './sinnohFrontierTeam'
import { commitSave, loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

async function write(save: SaveData, location: SaveLocation | null): Promise<void> {
  await writeSave(save)
  await commitSave(location)
}

const arcadeOf = (save: SaveData): DsFrontierRun | null => (save.dsFrontier?.run?.arcade ? save.dsFrontier.run : null)

async function ready() {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = arcadeOf(save)
  if (!rom || !run || run.phase !== 'ready') return null
  if (dsTeamRefusal(save.party, run.picks, 'single', readDsFrontier(rom).banned)) return null
  return { rom, save, run, arcade: run.arcade!, data: readDsFrontier(rom), tables: readDsArcade(rom) }
}

type Ready = NonNullable<Awaited<ReturnType<typeof ready>>>

const gridOf = (r: Ready): number[] => arcadeGrid(r.tables, r.run.round, r.run.battle, r.arcade.form, roller(r.run.seed, ARCADE_SALT.grid, r.run.round, r.run.battle))

/** Les équipes avec l'effet tiré (s'il y en a un), avant échange. */
function prepared(r: Ready) {
  const sides = arcadeSides(r.rom, r.data, r.run, r.save.party)
  const fx = arcadeApply(r.rom, r.tables, r.run, r.arcade.effect ?? FX.none, sides)
  return { sides: r.arcade.effect === FX.swap ? arcadeSwap(sides) : sides, fx }
}

async function open(location: SaveLocation | null): Promise<ArcadeOpen | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  // on parle au comptoir : un combat jamais fini est une défaite, une série en attente passe au repos
  if (save.dsFrontier?.run && save.dsFrontier.run.phase !== 'rest') {
    dsFrontierLoad(save)
    await write(save, location)
  }
  const data = readDsArcade(rom)
  const run = save.dsFrontier?.run
  return { counter: data.counter.map(engineText), scene: data.scene.map(engineText), running: run ? (run.building === 'arcade' ? 'here' : 'other') : null, player: save.trainerName }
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
  const run = dsStart(save, 'arcade', double ? 'double' : 'single', picks, Math.floor(Math.random() * 0x100000000))
  if (!run) return false
  run.arcade = arcadeRun()
  await write(save, location)
  return true
}

async function state(): Promise<ArcadeState | null> {
  const r = await ready()
  if (!r) return null
  const { run, arcade, tables } = r
  const names = await loadGameNames()
  const { sides } = prepared(r)
  const view = (team: StoredMon[]): ArcadeSide[] =>
    team.map((m) => {
      const s = gameDex.species.get(m.species)
      return { num: s.num, name: names?.species[s.num] ?? s.name, level: m.level, item: !!m.heldItem }
    })
  return {
    inSeries: run.battle + 1,
    brain: dsBrainAt(run.building, run.mode, run.round, run.battle),
    grid: gridOf(r),
    start: roller(run.seed, ARCADE_SALT.start, run.round, run.battle)(ARCADE_CELLS),
    step: (tables.speeds[arcade.speed] ?? tables.speeds[ARCADE_SPEED]) * ARCADE_TICK,
    random: arcade.random,
    effect: arcade.effect,
    mine: view(sides.mine),
    theirs: view(sides.theirs)
  }
}

/** La roulette s'arrête une seule fois par combat ; l'effet est noté avant d'être montré. */
async function stop(cell: number | null, location: SaveLocation | null): Promise<number | null> {
  const r = await ready()
  if (!r || r.arcade.effect !== null) return null
  const { run, arcade, save } = r
  const at = cell !== null && Number.isInteger(cell) && cell >= 0 && cell < ARCADE_CELLS ? cell : roller(run.seed, ARCADE_SALT.stop, run.round, run.battle)(ARCADE_CELLS)
  const effect = gridOf(r)[at]
  arcade.effect = effect
  arcade.random = effect === FX.random
  if (effect === FX.faster) arcade.speed = Math.min(7, arcade.speed + 1)
  if (effect === FX.slower) arcade.speed = Math.max(0, arcade.speed - 1)
  const gain = ARCADE_POINTS[effect]
  if (gain) dsFrontier(save).points = Math.min(DS_POINTS_MAX, dsFrontier(save).points + gain)
  await write(save, location)
  return effect
}

// Phrase de chaque effet dans la salle : [touché, personne de touché]
const LINES: Record<number, [number, number]> = { 0: [23, 23], 1: [27, 56], 2: [29, 58], 3: [31, 60], 4: [33, 62], 5: [35, 64], 8: [25, 25] }
const FIELD: Record<number, number> = { [FX.sun]: 40, [FX.rain]: 41, [FX.sand]: 42, [FX.hail]: 43, [FX.fog]: 44, [FX.room]: 45, [FX.swap]: 46, [FX.faster]: 47, [FX.slower]: 48, [FX.random]: 49, [FX.skip]: 53, [FX.none]: 54 }

async function notice(): Promise<ArcadeNotice | null> {
  const r = await ready()
  const effect = r?.arcade.effect
  if (!r || effect === null || effect === undefined) return null
  const scene = r.tables.scene.map(engineText)
  const { fx } = prepared(r)
  const names = await loadGameNames()
  const trainer = arcadeTrainers(r.data, r.run.seed, r.run.round, r.run.mode)[r.run.battle]
  const who = effect < FX.ally ? r.data.names[trainer] : r.save.trainerName
  const lines = [scene[22]]
  if (effect < FX.sun) {
    const kind = effect % FX.ally
    if (kind === FX.berry || kind === FX.item) {
      const item = itemLabel(`item:${itemFromDs(fx.item)}`, names)
      lines.push(scene[39], dsFill(scene[37], who, '', item))
    } else lines.push(dsFill(scene[LINES[kind][fx.immune ? 1 : 0]], who))
  } else if (ARCADE_POINTS[effect]) lines.push(dsFill(scene[50], r.save.trainerName, '', ARCADE_POINTS[effect]))
  else lines.push(scene[FIELD[effect]])
  return { effect, lines, skip: effect === FX.skip }
}

/** Case « combat évité » : la victoire vient de la roulette. */
async function skip(location: SaveLocation | null): Promise<DsTowerResultView | null> {
  const r = await ready()
  if (!r || r.arcade.effect !== FX.skip || !dsFightStart(r.save)) return null
  r.arcade.effect = null
  const end = dsFightEnd(r.save, true, r.tables.points)
  if (!end) return null
  await write(r.save, location)
  return end
}

export interface ArcadeBattle extends DsTowerFight {
  opening: (battle: Battle, foes: StoredMon[]) => void
  /** À la fin, avant le résultat : note la forme et les objets restants dans la série. */
  report: (party: PartyResult[]) => (run: DsFrontierRun) => void
}

/** Combat suivant, noté « en cours » sur le disque avant d'être rendu ; null s'il ne peut pas commencer. */
export async function arcadeFight(location: SaveLocation | null = null): Promise<ArcadeBattle | null> {
  const r = await ready()
  if (!r || r.arcade.effect === null || r.arcade.effect === FX.skip) return null
  const { rom, save, run, data } = r
  const effect = r.arcade.effect
  const { sides, fx } = prepared(r)
  if (!sides.mine.length || !sides.theirs.length || !dsFightStart(save)) return null
  const trainer = sides.trainer
  const cls = data.trainers[trainer].cls
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  let engine: Battle | null = null
  for (const m of sides.theirs) markSeen(save, m.species, m)
  await write(save, location)
  return {
    number: dsBattleNumber(run),
    brain,
    team: sides.mine,
    foe: {
      trainer,
      name: data.names[trainer],
      cls,
      clsName: (trainerClassNames(rom)[cls] ?? '').replace(/\{[^}]*\}/g, '').trim(),
      foes: sides.theirs,
      prize: 0,
      ai: brain !== null ? 7 : run.round < 2 ? 0 : run.round < 4 ? 1 : 7,
      items: [],
      double: run.mode === 'double',
      intro: data.messages[trainer * 3],
      winText: data.messages[trainer * 3 + 1],
      loseText: data.messages[trainer * 3 + 2]
    },
    opening: (battle, foes) => {
      engine = battle
      arcadeOpening(battle, foes, fx)
    },
    report: (party) => {
      const turns = engine?.turn ?? 0
      const form = arcadeForm(r.tables, party.filter((p) => p.hp > 0 && p.status).length, party.filter((p) => p.hp <= 0).length, turns)
      const items = engine && effect !== FX.swap ? arcadeItemsLeft(r.arcade, engine, sides.mine) : null
      return (now) => {
        if (!now.arcade) return
        now.arcade.form = form
        now.arcade.effect = null
        if (items) now.arcade.items = items
      }
    }
  }
}

async function announce(): Promise<ArcadeFight | null> {
  const r = await ready()
  if (!r) return null
  const trainer = arcadeTrainers(r.data, r.run.seed, r.run.round, r.run.mode)[r.run.battle]
  const brain = dsBrainAt(r.run.building, r.run.mode, r.run.round, r.run.battle)
  const scene = r.tables.scene.map(engineText)
  return {
    id: SINNOH_TRAINER + dsTowerFoeNumber(r.data.trainers[trainer].cls),
    brain,
    intro: brain === null ? engineText(r.data.messages[trainer * 3]) : scene[brain ? 78 : 77],
    win: engineText(r.data.messages[trainer * 3 + 1]),
    lose: engineText(r.data.messages[trainer * 3 + 2])
  }
}

export async function dsArcadeCall(req: DsArcadeAsk, location: SaveLocation | null = null): Promise<unknown> {
  switch (req.op) {
    case 'arcadeopen': return open(location)
    case 'arcadeexcluded': return excluded()
    case 'arcadeenter': return enter(req.slots, req.double === true, location)
    case 'arcadestate': return state()
    case 'arcadestop': return stop(req.cell, location)
    case 'arcadenotice': return notice()
    case 'arcadeskip': return skip(location)
    case 'arcadefight': return announce()
    case 'arcadeart': {
      const rom = await platinumRom()
      try {
        return rom ? arcadeArt(rom) : null
      } catch (e) {
        console.error(e)
        return null // images introuvables : la case est annoncée sans dessin
      }
    }
  }
}

export const isArcadeAsk = (req: { op: string }): req is DsArcadeAsk => req.op.startsWith('arcade')

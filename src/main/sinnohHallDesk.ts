// Comptoir du Hall de Combat côté jeu : une créature, type et rang choisis avant chaque combat. L'adversaire sort de
// la graine enregistrée ; la vraie créature n'est jamais modifiée (copie soignée pour chaque combat).
import { dsBattleNumber, dsBrainAt, dsFightStart, dsFrontier, dsFrontierLoad, dsStart, dsStreak, dsTowerFoeNumber, type DsFrontierRun } from '@shared/sinnohFrontier'
import { HALL_GRID, HALL_MATRON, HALL_MIN_LEVEL, HALL_RANKS, HALL_TYPES, hallAi, hallGroup, hallGroupOf, hallIv, hallLevel, hallRange, hallRankUp, type DsHallAsk, type DsHallRun, type HallFight, type HallOpen, type HallState } from '@shared/sinnohHall'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import { showdownItem } from '@shared/heldItems'
import { markSeen } from './captureSave'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { readDsFactory } from './nds/gen4/gen4FactoryData'
import { readDsFrontier, type DsFrontierData } from './nds/gen4/gen4FrontierData'
import { gen4Species } from './nds/gen4/gen4GameData'
import { readDsHall } from './nds/gen4/gen4HallData'
import { hallArt } from './nds/gen4/gen4HallGfx'
import { engineText } from './nds/gen4/gen4ScriptText'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import type { NdsRom } from './nds/ndsRom'
import { dsMonRefusal } from './sinnohFrontierRules'
import type { DsTowerFight } from './sinnohFrontierRun'
import { foeMon, roller } from './sinnohFrontierTeam'
import { commitSave, loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

async function write(save: SaveData, location: SaveLocation | null): Promise<void> {
  await writeSave(save)
  await commitSave(location)
}

const hallRun = (save: SaveData): DsFrontierRun | null => (save.dsFrontier?.run?.hall ? save.dsFrontier.run : null)
const num = (m: StoredMon): number => gameDex.species.get(m.species).num

async function refused(m: StoredMon): Promise<boolean> {
  const rom = await platinumRom()
  return !rom || m.level < HALL_MIN_LEVEL || !!dsMonRefusal(m, readDsFrontier(rom).banned)
}

interface HallFoe {
  trainer: number
  sheet: number
  level: number
  iv: number
  ai: number
}

/** L'adversaire du combat à venir (même résultat à chaque appel tant que rien n'est joué). */
function foeOf(rom: NdsRom, data: DsFrontierData, run: DsFrontierRun, level: number): HallFoe {
  const h = run.hall!
  const roll = roller(run.seed, 201, run.round, run.battle, h.type!)
  const count = data.hall.length
  const species = gen4Species(rom)
  const pick = (first: number, last: number, type: number | null): number => {
    const all = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((k) => data.hall[k] && data.hall[k].species !== h.species && (type === null || species[data.hall[k].species]?.types.includes(type)))
    const fresh = all.filter((k) => !h.used.includes(k))
    const from = fresh.length ? fresh : all
    return from.length ? from[roll(from.length)] : 0
  }
  const brain = dsBrainAt('hall', 'single', run.round, run.battle)
  if (brain !== null && h.type === HALL_MATRON) {
    // argent : le groupe de l'espèce du joueur ; or : le groupe le plus fort
    const [first, last] = hallGroup(brain === 1 ? 3 : hallGroupOf(data.hall.findIndex((s) => s.species === h.species)), count)
    return { trainer: data.brains[0] + 2 + brain, sheet: pick(first, last, null), level, iv: 31, ai: 7 }
  }
  const rank = h.ranks[h.type!] ?? 0
  const [first, last] = hallRange(rank, count)
  const sheet = pick(first, last, h.type) || pick(1, count - 1, h.type)
  // les dresseurs ordinaires : avant les cinq partenaires et les dix Cerveaux
  const normal = data.trainers.length - 15
  // un dresseur d'une classe qui va avec le type choisi ; sans la table (ou aucun dresseur libre) : au hasard
  const classes = readDsHall(rom).classes?.[HALL_GRID.indexOf(h.type!)] ?? []
  const free = Array.from({ length: normal }, (_, i) => i).filter((i) => !h.trainers.includes(i))
  const wanted = classes.length ? classes[roll(classes.length)] : -1
  let themed = free.filter((i) => data.trainers[i].cls === wanted)
  if (!themed.length) themed = free.filter((i) => classes.includes(data.trainers[i].cls))
  let trainer = themed.length ? themed[roll(themed.length)] : roll(normal)
  for (let i = 0; i < 20 && h.trainers.includes(trainer); i++) trainer = roll(normal)
  return { trainer, sheet, level: hallLevel(level, h.ranks, h.type!), iv: hallIv(rank), ai: hallAi(rank) }
}

/** Copie de combat de la créature inscrite : soignée, à son niveau. */
function copyOf(real: StoredMon): StoredMon {
  const m = structuredClone(real)
  m.uid = 'tower-0'
  delete m.status
  delete m.pp
  if (showdownItem(m.heldItem) === 'souldew') delete m.heldItem
  m.currentHp = computeStats(m)?.hp ?? m.currentHp
  return m
}

async function ready(): Promise<{ rom: NdsRom; save: SaveData; run: DsFrontierRun; mon: StoredMon } | null> {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = hallRun(save)
  const mon = run && save.party.find((m) => m.uid === run.picks[0])
  return rom && run && mon && run.phase === 'ready' ? { rom, save, run, mon } : null
}

/** Combat suivant, noté « en cours » sur le disque avant d'être rendu ; null s'il ne peut pas commencer. */
export async function hallBattle(location: SaveLocation | null = null): Promise<DsTowerFight | null> {
  const got = await ready()
  if (!got || got.run.hall!.type === null || (await refused(got.mon))) return null
  const { rom, save, run, mon } = got
  const data = readDsFrontier(rom)
  const f = foeOf(rom, data, run, mon.level)
  const sheet = data.hall[f.sheet]
  const foe = sheet && foeMon(rom, { sheet, id: f.sheet, item: sheet.item }, f.iv, roller(run.seed, 202, run.round, run.battle), 0, f.level)
  if (!foe || !dsFightStart(save)) return null
  const cls = data.trainers[f.trainer].cls
  markSeen(save, foe.species, foe)
  await write(save, location)
  return {
    number: dsBattleNumber(run),
    brain: dsBrainAt(run.building, run.mode, run.round, run.battle),
    team: [copyOf(mon)],
    foe: {
      trainer: f.trainer,
      name: data.names[f.trainer],
      cls,
      clsName: (trainerClassNames(rom)[cls] ?? '').replace(/\{[^}]*\}/g, '').trim(),
      foes: [foe],
      prize: 0,
      ai: f.ai,
      items: [],
      double: false,
      intro: data.messages[f.trainer * 3],
      winText: data.messages[f.trainer * 3 + 1],
      loseText: data.messages[f.trainer * 3 + 2]
    }
  }
}

/** Après un combat (le moteur seul l'appelle, via dsTowerResult) : rangs, records, fiches jouées. */
export async function hallAfter(save: SaveData, run: DsFrontierRun, won: boolean): Promise<void> {
  const h = run.hall!
  const f = dsFrontier(save)
  const rom = await platinumRom()
  if (!won) {
    delete f.hall
    return
  }
  const mon = save.party.find((m) => m.uid === run.picks[0])
  // l'état est celui d'avant la victoire : on rejoue le tirage pour noter la fiche et le dresseur
  if (rom && mon && h.type !== null) {
    const before = { ...run, battle: run.battle - 1 }
    const foe = foeOf(rom, readDsFrontier(rom), before, mon.level)
    h.used.push(foe.sheet)
    h.trainers.push(foe.trainer)
    hallRankUp(h.ranks, h.type)
  }
  h.type = null
  f.hall = { species: h.species, ranks: [...h.ranks] }
  const records = (f.hallRecords ??= {})
  records[h.species] = Math.max(records[h.species] ?? 0, dsStreak(save, 'hall', 'single').current)
}

async function open(location: SaveLocation | null): Promise<HallOpen | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  // on parle au comptoir : un combat jamais fini est une défaite, une série en attente passe au repos
  if (save.dsFrontier?.run && save.dsFrontier.run.phase !== 'rest') {
    dsFrontierLoad(save)
    await write(save, location)
  }
  const data = readDsHall(rom)
  const run = save.dsFrontier?.run
  return { counter: data.counter.map(engineText), scene: data.scene.map(engineText), running: run ? (run.building === 'hall' ? 'here' : 'other') : null, player: save.trainerName, art: hallArt(rom) }
}

const nameOf = async (species: number): Promise<string> => (await loadGameNames())?.species[species] ?? String(species)

async function streak(slot: number): Promise<{ old: string | null; name: string } | null> {
  const save = await loadSave()
  const mon = save.party[slot]
  if (!mon) return null
  const prev = save.dsFrontier?.hall
  const running = dsStreak(save, 'hall', 'single').current > 0
  return { old: running && prev && prev.species !== num(mon) ? await nameOf(prev.species) : null, name: await nameOf(num(mon)) }
}

async function enter(slot: number, location: SaveLocation | null): Promise<boolean> {
  const save = await loadSave()
  const mon = save.party[slot]
  if (!mon || (await refused(mon))) return false
  const species = num(mon)
  const counter = dsStreak(save, 'hall', 'single')
  let prev = dsFrontier(save).hall
  if (!prev || prev.species !== species) counter.current = 0
  if (!counter.current) prev = undefined
  const run = dsStart(save, 'hall', 'single', [mon.uid], Math.floor(Math.random() * 0x100000000))
  if (!run) return false
  run.hall = { species, ranks: prev ? [...prev.ranks] : Array<number>(HALL_TYPES).fill(0), type: null, used: [], trainers: [] }
  dsFrontier(save).hall = { species, ranks: [...run.hall.ranks] }
  await write(save, location)
  return true
}

async function state(): Promise<HallState | null> {
  const got = await ready()
  if (!got) return null
  const { rom, run } = got
  const h: DsHallRun = run.hall!
  const names = readDsFactory(rom).types
  return {
    inSeries: run.battle + 1,
    brain: dsBrainAt(run.building, run.mode, run.round, run.battle),
    chosen: h.type !== null,
    name: await nameOf(h.species),
    types: HALL_GRID.map((type) => ({ type, name: names[type > 8 ? type + 1 : type] ?? '', rank: h.ranks[type] ?? 0 }))
  }
}

/** Le choix est fixé une fois : on ne peut pas changer d'adversaire après l'avoir vu. */
async function pick(type: number, location: SaveLocation | null): Promise<boolean> {
  const got = await ready()
  if (!got || got.run.hall!.type !== null) return false
  const { save, run } = got
  const matron = dsBrainAt(run.building, run.mode, run.round, run.battle) !== null
  const ok = matron ? type === HALL_MATRON : Number.isInteger(type) && type >= 0 && type < HALL_TYPES && (run.hall!.ranks[type] ?? 0) < HALL_RANKS
  if (!ok) return false
  run.hall!.type = type
  await write(save, location)
  return true
}

async function announce(): Promise<HallFight | null> {
  const got = await ready()
  if (!got || got.run.hall!.type === null) return null
  const { rom, run, mon } = got
  const data = readDsFrontier(rom)
  const f = foeOf(rom, data, run, mon.level)
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  const scene = readDsHall(rom).scene.map(engineText)
  return {
    id: SINNOH_TRAINER + dsTowerFoeNumber(data.trainers[f.trainer].cls),
    brain,
    // la Meneuse parle avec les phrases de la salle (rangs supposés)
    intro: brain === null ? engineText(data.messages[f.trainer * 3]) : scene[brain ? 35 : 33],
    win: engineText(data.messages[f.trainer * 3 + 1]),
    lose: engineText(data.messages[f.trainer * 3 + 2])
  }
}

export async function dsHallCall(req: DsHallAsk, location: SaveLocation | null = null): Promise<unknown> {
  switch (req.op) {
    case 'hallopen': return open(location)
    case 'halleligible': {
      const { party } = await loadSave()
      const out: number[] = []
      for (let i = 0; i < party.length; i++) if (await refused(party[i])) out.push(i)
      return out
    }
    case 'hallstreak': return streak(Number(req.slot))
    case 'hallenter': return enter(Number(req.slot), location)
    case 'hallstate': return state()
    case 'hallpick': return pick(Number(req.type), location)
    case 'hallfight': return announce()
  }
}

export const isHallAsk = (req: { op: string }): req is DsHallAsk => req.op.startsWith('hall')

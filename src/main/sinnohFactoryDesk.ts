// Comptoir de l'Usine de Combat côté jeu : l'écran n'envoie que des numéros de choix, le jeu vérifie, refait la
// série depuis la graine et l'écrit sur le disque à chaque pas. La vraie équipe n'est ni lue ni touchée.
import { dsBattleNumber, dsBrainAt, dsFightStart, dsFrontierLoad, dsStart, dsTowerFoeNumber, type DsFrontierRun } from '@shared/sinnohFrontier'
import { factoryChoose, factorySwap, type DsFactoryAsk, type FactoryArt, type FactoryMonView, type FactoryOpen, type FactoryState } from '@shared/sinnohFactory'
import { dsFill } from '@shared/sinnohFrontierFlow'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { itemLabel } from './bagUse'
import { markSeen } from './captureSave'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { readDsFactory } from './nds/gen4/gen4FactoryData'
import { factoryArt } from './nds/gen4/gen4FactoryGfx'
import { readDsFrontier } from './nds/gen4/gen4FrontierData'
import { gen4Species } from './nds/gen4/gen4GameData'
import { engineText } from './nds/gen4/gen4ScriptText'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import type { NdsRom } from './nds/ndsRom'
import { factoryMons, factoryPercent, factoryReplay, type Rental } from './sinnohFactoryTeam'
import { NATURES } from './sinnohFrontierTeam'
import type { DsTowerFight } from './sinnohFrontierRun'
import { commitSave, loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

// Types de la ROM dans son ordre (le 10e ne sert pas)
const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', '???', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']

async function write(save: SaveData, location: SaveLocation | null): Promise<void> {
  await writeSave(save)
  await commitSave(location)
}

const factoryRun = (save: SaveData): DsFrontierRun | null => (save.dsFrontier?.run?.building === 'factory' ? save.dsFrontier.run : null)

/** Objet tenu : nom de la ROM, qu'il soit connu du moteur de combat ou seulement de son numéro. */
function heldLabel(held: string | undefined, names: GameNames | null): string {
  if (!held) return ''
  if (held.startsWith('item:')) return itemLabel(held, names)
  const item = gameDex.items.get(held)
  return names?.dsItems?.[item.num] ?? item.name
}

export function monView(rom: NdsRom, names: GameNames | null, mon: StoredMon, types: string[]): FactoryMonView {
  const species = gameDex.species.get(mon.species)
  const own = gen4Species(rom)[species.num]
  const typeIds = [...new Set(own?.types ?? [])]
  const ability = gameDex.abilities.get(mon.ability)
  return {
    num: species.num,
    female: mon.gender === 'F',
    form: 0,
    name: names?.species[species.num] ?? species.name,
    level: mon.level,
    gender: mon.gender,
    // les types d'espèce comptent sans le 10e (« ??? ») de la liste des noms
    types: typeIds.map((t) => types[t > 8 ? t + 1 : t] ?? ''),
    nature: names?.dsNatures?.[NATURES.indexOf(mon.nature)] ?? mon.nature,
    ability: names?.dsAbilities?.[ability.num] ?? ability.name,
    item: heldLabel(mon.heldItem, names),
    moves: mon.moves.map((id) => {
      const m = gameDex.moves.get(id)
      return { name: names?.moves[m.num] ?? m.name, type: types[TYPES.indexOf(m.type)] ?? '' }
    })
  }
}

const moveName = (names: GameNames | null, mon: StoredMon): string => {
  const m = gameDex.moves.get(mon.moves[0])
  return names?.moves[m.num] ?? m.name
}

/** Indice donné avant un combat : de moins en moins précis d'une série à l'autre. */
function hintOf(scene: string[], round: number, foes: FactoryMonView[], move: string, types: string[]): string {
  const [a, b, c] = foes.map((m) => m.name)
  if (round === 0) return dsFill(scene[21], '', a, '', b, '', c)
  if (round === 1) return dsFill(scene[22], '', a, '', b)
  if (round === 2) return dsFill(scene[23], move, a)
  if (round === 3) return dsFill(scene[24], move)
  const count = new Map<string, number>()
  for (const t of foes.flatMap((m) => m.types)) count.set(t, (count.get(t) ?? 0) + 1)
  // à égalité, le type qui vient le premier dans la liste de la ROM
  const [best] = [...count].sort((x, y) => y[1] - x[1] || types.indexOf(x[0]) - types.indexOf(y[0]))
  return best && best[1] > 1 ? dsFill(scene[25], best[0]) : scene[26]
}

async function open(location: SaveLocation | null): Promise<FactoryOpen | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  // on parle au comptoir : un combat jamais fini est une défaite, une série en attente passe au repos
  if (save.dsFrontier?.run && save.dsFrontier.run.phase !== 'rest') {
    dsFrontierLoad(save)
    await write(save, location)
  }
  const data = readDsFactory(rom)
  const run = save.dsFrontier?.run
  return {
    counter: data.counter.map(engineText),
    scene: data.scene.map(engineText),
    app: data.app.map(engineText),
    running: run ? (run.building === 'factory' ? 'here' : 'other') : null,
    player: save.trainerName
  }
}

async function enter(mode: 'single' | 'double', openLevel: boolean, location: SaveLocation | null): Promise<boolean> {
  if ((mode !== 'single' && mode !== 'double') || !(await platinumRom())) return false
  const save = await loadSave()
  if (!dsStart(save, 'factory', mode, [], Math.floor(Math.random() * 0x100000000), openLevel === true)) return false
  await write(save, location)
  return true
}

async function state(): Promise<FactoryState | null> {
  const rom = await platinumRom()
  const run = factoryRun(await loadSave())
  if (!rom || !run || run.phase !== 'ready') return null
  const names = await loadGameNames()
  const fd = readDsFactory(rom)
  const f = run.factory!
  const r = factoryReplay(rom, run)
  const views = (rentals: Rental[]): { mons: StoredMon[]; view: FactoryMonView[] } => {
    const mons = factoryMons(rom, run, rentals, 'rent')
    return { mons, view: mons.map((m) => monView(rom, names, m, fd.types)) }
  }
  const foes = views(r.foes)
  const swap = !!r.team && run.battle > 0 && f.swaps.length < run.battle
  return {
    inSeries: run.battle + 1,
    brain: dsBrainAt(run.building, run.mode, run.round, run.battle),
    hint: hintOf(fd.scene.map(engineText), run.round, foes.view, moveName(names, foes.mons[0]), fd.types),
    offers: r.team ? [] : views(r.offers).view,
    team: r.team ? views(r.team).view : [],
    others: swap ? views(r.beaten).view : [],
    choose: !r.team,
    swap
  }
}

async function change(op: (run: DsFrontierRun | undefined) => boolean, location: SaveLocation | null): Promise<boolean> {
  const save = await loadSave()
  if (!factoryRun(save) || !op(save.dsFrontier!.run)) return false
  await write(save, location)
  return true
}

export interface FactoryBattle extends DsTowerFight {
  intro: string
}

/** Combat suivant, noté « en cours » sur le disque avant d'être rendu ; null s'il ne peut pas commencer. */
export async function factoryFight(location: SaveLocation | null = null): Promise<FactoryBattle | null> {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = factoryRun(save)
  if (!rom || !run?.factory?.picks || run.factory.swaps.length !== run.battle) return null
  const r = factoryReplay(rom, run)
  const data = readDsFrontier(rom)
  const trainer = r.trainers[run.battle]
  const cls = data.trainers[trainer].cls
  const team = factoryMons(rom, run, r.team!, 'rent')
  const foes = factoryMons(rom, run, r.foes, 'foe')
  if (team.length < 3 || foes.length < 3 || !dsFightStart(save)) return null
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  const fight: FactoryBattle = {
    number: dsBattleNumber(run),
    brain,
    team,
    intro: data.messages[trainer * 3],
    foe: {
      trainer,
      name: data.names[trainer],
      cls,
      clsName: (trainerClassNames(rom)[cls] ?? '').replace(/\{[^}]*\}/g, '').trim(),
      foes,
      prize: 0,
      // les premières séries, les adversaires choisissent au hasard
      ai: brain !== null ? 7 : run.round < 2 ? 0 : run.round < 4 ? 1 : 7,
      items: [],
      double: run.mode === 'double',
      intro: data.messages[trainer * 3],
      winText: data.messages[trainer * 3 + 1],
      loseText: data.messages[trainer * 3 + 2]
    }
  }
  for (const m of foes) markSeen(save, m.species, m)
  await write(save, location)
  return fight
}

/** Ce que le combat à venir annonce à l'écran (le Chef d'Usine cite l'équipe prêtée). */
async function announce(): Promise<import('@shared/sinnohFactory').FactoryFight | null> {
  const rom = await platinumRom()
  const run = factoryRun(await loadSave())
  if (!rom || !run || run.phase !== 'ready' || !run.factory?.picks || run.factory.swaps.length !== run.battle) return null
  const data = readDsFrontier(rom)
  const names = await loadGameNames()
  const r = factoryReplay(rom, run)
  const trainer = r.trainers[run.battle]
  const brain = dsBrainAt(run.building, run.mode, run.round, run.battle)
  const team = factoryMons(rom, run, r.team!, 'rent').map((m) => names?.species[gameDex.species.get(m.species).num] ?? m.species)
  const scene = readDsFactory(rom).scene.map(engineText)
  return {
    id: SINNOH_TRAINER + dsTowerFoeNumber(data.trainers[trainer].cls),
    brain,
    intro: brain === null ? engineText(data.messages[trainer * 3]) : dsFill(scene[brain ? 37 : 36], team[0], team[1], team[2], factoryPercent(run.seed, run.round, run.battle)),
    win: engineText(data.messages[trainer * 3 + 1]),
    lose: engineText(data.messages[trainer * 3 + 2])
  }
}

async function art(): Promise<FactoryArt | null> {
  const rom = await platinumRom()
  return rom ? factoryArt(rom) : null
}

export async function dsFactoryCall(req: DsFactoryAsk, location: SaveLocation | null = null): Promise<unknown> {
  switch (req.op) {
    case 'factoryopen': return open(location)
    case 'factoryenter': return enter(req.mode, req.open, location)
    case 'factorystate': return state()
    case 'factorychoose': return Array.isArray(req.picks) && change((run) => factoryChoose(run, req.picks), location)
    case 'factoryswap': return change((run) => factorySwap(run, Number(req.give), Number(req.take)), location)
    case 'factoryfight': return announce()
    case 'factoryart': return art()
  }
}

export const isFactoryAsk = (req: { op: string }): req is DsFactoryAsk => req.op.startsWith('factory')

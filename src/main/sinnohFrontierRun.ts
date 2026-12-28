// La Tour de Combat vue par l'écran : entrer, lancer le combat suivant, se reposer, reprendre, abandonner.
// La partie est écrite sur le disque à chaque pas (le jeu d'origine sauvegarde lui aussi), pour qu'on ne puisse
// pas fermer le jeu pour effacer une défaite. Le résultat d'un combat ne vient que du moteur (dsTowerResult).
import { dsAbandon, dsBattleNumber, dsBrainAt, dsFightEnd, dsFightStart, dsFrontier, dsRest, dsResume, dsStart, dsStreak, type DsFightEnd, type DsFrontierMode, type DsFrontierRun, type DsFrontierSave } from '@shared/sinnohFrontier'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import { markSeen } from './captureSave'
import { towerRibbons } from './sinnohGifts'
import { readDsCastle } from './nds/gen4/gen4CastleData'
import { readDsArcade } from './nds/gen4/gen4ArcadeData'
import { readDsFactory } from './nds/gen4/gen4FactoryData'
import { readDsFrontier } from './nds/gen4/gen4FrontierData'
import { readDsHall } from './nds/gen4/gen4HallData'
import { hallAfter } from './sinnohHallDesk'
import { commitSave, loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { dsCopies, dsTeamRefusal, type DsRefusal } from './sinnohFrontierRules'
import { frontierFoes, type FrontierFoe } from './sinnohFrontierTeam'

async function write(save: SaveData, location: SaveLocation | null): Promise<void> {
  await writeSave(save)
  await commitSave(location)
}

export async function dsTowerState(): Promise<DsFrontierSave> {
  return dsFrontier(await loadSave())
}

/** Inscription (Solo ou Duo ; le Multi attend son partenaire) ; null = acceptée. */
export async function dsTowerEnter(mode: DsFrontierMode, picks: string[], location: SaveLocation | null): Promise<DsRefusal | 'running' | 'unavailable' | null> {
  const rom = await platinumRom()
  if (!rom || mode === 'multi') return 'unavailable'
  const save = await loadSave()
  const why = dsTeamRefusal(save.party, picks, mode, readDsFrontier(rom).banned)
  if (why) return why
  if (!dsStart(save, 'tower', mode, picks, Math.floor(Math.random() * 0x100000000))) return 'running'
  await write(save, location)
  return null
}

export interface DsTowerFight {
  number: number // numéro du combat dans la série de victoires
  brain: 0 | 1 | null
  foe: FrontierFoe
  team: StoredMon[] // copies à donner au moteur
}

/** Combat suivant, noté « en cours » sur le disque avant d'être rendu ; null s'il ne peut pas commencer. */
export async function dsTowerFight(location: SaveLocation | null, rate?: (species: string) => number | undefined): Promise<DsTowerFight | null> {
  const rom = await platinumRom()
  const save = await loadSave()
  const run = save.dsFrontier?.run
  if (!rom || !run || dsTeamRefusal(save.party, run.picks, run.mode, readDsFrontier(rom).banned)) return null
  const [foe] = frontierFoes(rom, run.mode, run.seed, run.round, run.battle)
  if (!dsFightStart(save)) return null
  const fight = { number: dsBattleNumber(run), brain: dsBrainAt(run.building, run.mode, run.round, run.battle), foe, team: dsCopies(save.party, run.picks, rate) }
  for (const m of foe.foes) markSeen(save, m.species, m)
  await write(save, location)
  return fight
}

/** À appeler par le processus principal à la fin du combat, jamais par l'écran. */
export async function dsTowerResult(won: boolean, location: SaveLocation | null, report?: (run: DsFrontierRun, save: SaveData, won: boolean) => void): Promise<DsFightEnd | null> {
  const rom = await platinumRom()
  const save = await loadSave()
  const factory = save.dsFrontier?.run?.building === 'factory'
  const run = save.dsFrontier?.run
  const tower = run?.building === 'tower' ? { mode: run.mode, picks: [...run.picks] } : null
  const table = !rom ? [] : run?.castle ? readDsCastle(rom).points : run?.arcade ? readDsArcade(rom).points : run?.hall ? readDsHall(rom).points : factory ? readDsFactory(rom).points : readDsFrontier(rom).towerPoints
  const end = dsFightEnd(save, won, table)
  if (end && run?.hall) await hallAfter(save, run, end.won)
  if (end && run) report?.(run, save, end.won)
  if (end?.won && end.over && tower) towerRibbons(save, tower.mode, tower.picks, end.brain, dsStreak(save, 'tower', tower.mode).current)
  if (end) await write(save, location)
  return end
}

async function change(op: (save: SaveData) => boolean, location: SaveLocation | null): Promise<boolean> {
  const save = await loadSave()
  if (!op(save)) return false
  await write(save, location)
  return true
}

export const dsTowerRest = (location: SaveLocation | null): Promise<boolean> => change(dsRest, location)
export const dsTowerResume = (location: SaveLocation | null): Promise<boolean> => change(dsResume, location)
export const dsTowerAbandon = (location: SaveLocation | null): Promise<boolean> => change(dsAbandon, location)

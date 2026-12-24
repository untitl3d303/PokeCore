// Concours (Émeraude) : état du concours en cours (en mémoire, comme la ROM) et specials du Hall de Nénucrique qui lisent l'équipe ou la sauvegarde.
// Les règles (éligibilité, rubans, gagnant, tableaux) sont dans shared/contestFlow.ts et shared/contestHall.ts ; ici : la sauvegarde et la ROM.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { newContest, type PlayerEntry } from '@shared/contest'
import { beginResults as flowBegin, flowSpecial, paintingAt, type FlowEnv, type FlowState, type FlowVars } from '@shared/contestFlow'
import { CAPTIONS_PER_CATEGORY, NUM_WINNERS, PLAYER_INDEX, type ContestSession, type ContestWinnerSave } from '@shared/contestHall'
import type { ContestGfx } from '@shared/contestGfxTypes'
import type { ContestHallGfx, ContestHallPayload, PaintingInfo } from '@shared/contestHallGfx'
import type { ContestOutcome } from '@shared/contestShow'
import type { ContestData } from '@shared/contestTypes'
import type { SpecialResult } from '@shared/daycare'
import { sysIds } from '@shared/gameProfile'
import { findScarfIds, scarfCategory } from '@shared/contestScarf'
import { playerEntry } from './contestEntry'
import { paintWinner, personalityOf } from './contestPaint'
import { loadGameNames, speciesName } from './frNames'
import { cacheDirFor } from './mapCache'
import { formOf } from '@shared/unown'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import type { SaveData, StoredMon } from '@shared/mon'

export type { FlowVars as ContestVars }

export interface ContestFile {
  data: ContestData
  gfx: ContestGfx
  moveNames: string[]
  hall?: ContestHallGfx | null
}

let cached: { sha1: string; file: ContestFile } | null = null
export async function loadContestFile(): Promise<ContestFile | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cached?.sha1 === rom.sha1) return cached.file
  try {
    const file = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'contest.json'), 'utf-8')) as ContestFile
    cached = { sha1: rom.sha1, file }
    return file
  } catch {
    return null
  }
}

const state: FlowState = { session: null, caption: 0 }

// Au début, le Hall montre les gagnants du jeu (8 places comme la ROM) ; le Musée est vide
function defaultWinners(file: ContestFile | null): (ContestWinnerSave | null)[] {
  const list: (ContestWinnerSave | null)[] = (file?.hall?.defaults ?? []).map((d) => ({ species: d.species, nickname: d.nickname, trainer: d.trainer, category: d.category, rank: d.rank, shiny: false }))
  while (list.length < NUM_WINNERS) list.push(null)
  return list
}
export const currentSession = (): ContestSession | null => state.session
export const setOutcome = (o: ContestOutcome | null): void => {
  if (state.session) state.session.outcome = o
}

export const nicknameOf = async (mon: StoredMon): Promise<string> => {
  const names = await loadGameNames()
  return (mon.nickname || speciesName(names, mon.species) || mon.species).toUpperCase().slice(0, 10)
}

// Foulard de condition tenu (catégorie 0-4) : les 5 foulards sont retrouvés dans la table des objets de la ROM
export const scarfOf = async (mon: StoredMon): Promise<number | null> => scarfCategory(mon.heldItem, findScarfIds((await loadGameNames())?.items ?? []))

// L'environnement du moment : équipe et gagnants copiés de la sauvegarde, tirage des adversaires depuis la ROM
async function envOf(save: SaveData): Promise<{ env: FlowEnv; commit: () => Promise<void> }> {
  const file = await loadContestFile()
  const flags = new Set(save.story.flags)
  const cleared = sysIds('emerald').gameClear.some((f) => flags.has(f))
  const names = await Promise.all(save.party.map((m) => nicknameOf(m)))
  const scarves = await Promise.all(save.party.map((m) => scarfOf(m)))
  const env: FlowEnv = {
    party: save.party.map((m) => ({ egg: m.egg !== undefined, hp: m.currentHp, shiny: m.shiny, ribbons: m.contestRibbons ? [...m.contestRibbons] : undefined, artist: !!m.ribbons?.includes('artist') })),
    winners: save.contestWinners ? [...save.contestWinners] : defaultWinners(file),
    random: Math.random,
    dirty: false,
    makeSession: (slot, category, rank) => {
      const mon = save.party[slot]
      if (!file || !mon) return null
      const { entry } = playerEntry(mon, save.trainerName, names[slot], scarves[slot])
      const c = newContest(file.data, { category: category as 0, rank, player: entry as PlayerEntry, gameCleared: cleared }, Math.random)
      return {
        slot, category, rank, opponents: c.mons.slice(0, PLAYER_INDEX).map((m) => m.opponentIndex), round1: [...c.round1], outcome: null,
        names: c.mons.map((m, i) => ({ nickname: m.nickname, trainer: m.trainer, species: m.species, form: i === PLAYER_INDEX ? formOf(m.species, mon) : undefined, gfx: m.gfx, shiny: i === PLAYER_INDEX && mon.shiny }))
      }
    }
  }
  const commit = async (): Promise<void> => {
    if (!env.dirty) return
    env.party.forEach((p, i) => {
      const m = save.party[i]
      if (!m) return
      if (p.ribbons) m.contestRibbons = p.ribbons
      if (p.artist && !m.ribbons?.includes('artist')) m.ribbons = [...(m.ribbons ?? []), 'artist']
    })
    save.contestWinners = [...env.winners]
    while (save.contestWinners.length < NUM_WINNERS) save.contestWinners.push(null)
    await writeSave(save)
  }
  return { env, commit }
}

export async function contestSpecial(id: number, v: FlowVars): Promise<SpecialResult | null> {
  const save = await loadSave()
  const { env, commit } = await envOf(save)
  const r = flowSpecial(id, v, state, env)
  await commit()
  return r
}

// Début de l'écran des résultats : le gagnant est gardé pour le tableau du Hall
export async function beginResults(): Promise<{ session: ContestSession } | null> {
  const save = await loadSave()
  const { env, commit } = await envOf(save)
  const s = flowBegin(state, env)
  await commit()
  return s ? { session: s } : null
}

// Images et textes des écrans du Hall (aucun monstre nécessaire)
export async function hallPayload(): Promise<ContestHallPayload | null> {
  const file = await loadContestFile()
  if (!file?.hall) return null
  return { hall: file.hall, categories: file.data.texts.categories, ranks: file.data.texts.ranks }
}

// Tableau n : gagnant gardé (ou gagnant du jeu) et image peinte par la fonction de la ROM
export async function paintingInfo(n: number): Promise<PaintingInfo | null> {
  const save = await loadSave()
  const { env } = await envOf(save)
  const p = paintingAt(n, state, env, [])
  if (!p) return null
  const w = p.w
  const category = p.kind === 'hall' ? w.category : Math.floor(w.category / CAPTIONS_PER_CATEGORY)
  const isDefault = (await loadContestFile())?.hall?.defaults.some((d) => d.nickname === w.nickname && d.trainer === w.trainer) ?? false
  const rgba = await paintWinner(w, category, isDefault ? 0 : personalityOf(w))
  return { kind: p.kind, species: w.species, nickname: w.nickname, trainer: w.trainer, category, caption: p.kind === 'hall' ? w.rank : w.category, rank: w.rank, rgba }
}

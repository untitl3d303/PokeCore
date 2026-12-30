// Combat de 7e génération : canaux côté processus principal. Le joueur est p1, l'ordinateur p2.
import { ipcMain } from 'electron'
import { IPC7, type AiLevel7, type Reply7, type Start7, type Update7 } from '@shared/battle7Ipc'
import type { Names7 } from '@shared/battle7Text'
import type { Set7, SlotChoice7 } from '@shared/battle7Types'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { tr } from '@shared/lang/tr'
import { allSpecies7, dex7, items7, namesFrom, speciesDetail, speciesEntry } from './battle7Data'
import { aiPlay } from './battle7Ai'
import { presets7 } from './battle7Presets'
import { registerBattle7ViewIpc } from './battle7View'
import { registerBattleLikelyIpc } from './battleLikely'
import { randomTeam } from './battle7Random'
import { Battle7 } from './battle7Session'
import { readySet, teamProblems } from './battle7Team'
import { loadGameNames } from './frNames'

let provider: (() => Promise<Names7>) | null = null
/** Branchement de la lecture de la ROM de 7e génération : ses noms remplacent ceux d'ici. */
export function setNames7Provider(p: () => Promise<Names7>): void {
  provider = p
}
const names7 = async (): Promise<Names7> => (provider ? provider() : namesFrom(await loadGameNames()))

interface Running { game: Battle7; level: AiLevel7 }
const running = new Map<string, Running>()
let nextId = 1

// Joue les tours où seul l'ordinateur a quelque chose à décider (remplacer un K.O.).
function settle(id: string, r: Running): Update7 {
  const { game } = r
  while (!game.over && !game.request('p1') && aiPlay(game, 'p2', r.level));
  if (game.over) running.delete(id)
  return { id, events: game.take(), request: game.request('p1'), winner: game.winner, over: game.over }
}

/** capacités Z qu'un {#Mon} peut lancer avec son Cristal : leurs effets se préparent comme les autres */
function zMovesOf(item: string | undefined, moves: string[]): number[] {
  const crystal = dex7.items.get(item ?? '')
  if (!crystal.zMove) return []
  const known = moves.map((n) => dex7.moves.get(n))
  const usable = known.some((m) => (crystal.zMoveFrom ? m.name === crystal.zMoveFrom : m.category !== 'Status' && m.type === crystal.zMoveType))
  return usable ? dex7.moves.all().filter((m) => m.isZ === crystal.id).map((m) => m.num) : []
}

export function registerBattle7Ipc(): void {
  if (!GEN7_PLAYABLE) return
  registerBattle7ViewIpc()
  registerBattleLikelyIpc()
  ipcMain.handle(IPC7.battle7Start, async (_e, o: Start7): Promise<Reply7> => {
    try {
      const level: AiLevel7 = o.level === 0 || o.level === 2 ? o.level : 1
      const seed = Number.isInteger(o.seed) ? o.seed! : Math.floor(Math.random() * 0x7fffffff)
      const teams = { p1: o.team, p2: o.foe ?? randomTeam(seed ^ 0x5a5a, Math.max(1, Math.min(6, o.team?.length || 6))) }
      const game = new Battle7({
        mode: o.mode === 'doubles' ? 'doubles' : 'singles',
        teams,
        names: await names7(), seed, canRun: !!o.canRun
      })
      running.clear() // un seul combat à la fois
      const id = `g7-${nextId++}`
      const r = { game, level }
      running.set(id, r)
      const moves = Object.values(teams).flatMap((t) => t.flatMap((m) => [...m.moves.map((n) => dex7.moves.get(n).num), ...zMovesOf(m.item, m.moves)]))
      return { ok: true, update: { ...settle(id, r), moves } }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
  ipcMain.handle(IPC7.battle7Choose, (_e, id: string, choice: SlotChoice7[] | 'forfeit' | 'run'): Reply7 => {
    const r = running.get(id)
    if (!r) return { ok: false, error: tr('Combat terminé ou inconnu.', 'Battle over or unknown.') }
    const { game } = r
    if (choice === 'forfeit') game.forfeit('p1')
    else if (choice === 'run') {
      if (!game.run()) return { ok: false, error: tr('Impossible de fuir ce combat.', 'You cannot run from this battle.') }
    } else {
      // l'ordinateur choisit avant de connaître le choix du joueur
      if (game.request('p2')) aiPlay(game, 'p2', r.level)
      const res = game.choose('p1', choice)
      if (!res.ok) return res
    }
    return { ok: true, update: settle(id, r) }
  })
  ipcMain.handle(IPC7.battle7Quit, (_e, id: string) => void running.delete(id))
  ipcMain.handle(IPC7.battle7Species, async () => {
    const names = await names7()
    return allSpecies7().map((s) => speciesEntry(s, names))
  })
  ipcMain.handle(IPC7.battle7Detail, async (_e, species: string) => speciesDetail(String(species), await names7()))
  ipcMain.handle(IPC7.battle7Items, async () => items7(await names7()))
  ipcMain.handle(IPC7.battle7Ready, (_e, species: string, level?: number) => readySet(String(species), level))
  ipcMain.handle(IPC7.battle7Check, (_e, team: Set7[]) => teamProblems(team))
  ipcMain.handle(IPC7.battle7Presets, () => presets7())
  ipcMain.handle(IPC7.battle7Random, (_e, seed?: number, size?: number) => randomTeam(seed ?? Math.floor(Math.random() * 0x7fffffff), size))
}

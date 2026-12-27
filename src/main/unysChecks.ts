// Ce que les juges et les petits défis d'Unys lisent ou notent dans la partie : Dex, concours de pêche, podomètre,
// équipe qui a gagné chaque Badge.
import { unysSpotGift } from './unysSpots'
import { unysHollowAsk } from './unysHollows'
import type { SaveData } from '@shared/mon'
import { ASK, STEPS } from '@shared/unysAsk'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { boatAsk, boatRoom, boatStep } from './unysBoat'
import { readBoat } from './nds/gen5/gen5Boat'
import { onScale, readDexScales, readFishingContest, type DexScales } from './nds/gen5/gen5Evals'
import { gen5Wild } from './nds/gen5/gen5Wild'
import type { NdsRom } from './nds/ndsRom'
import { speciesId } from './trainerBattle'
import { unysRegionalDex } from './unysSource'
import { unysSeason } from '@shared/unysSeason'

const NATIONAL = 649
const KINDS = { national: 1, seen: 2, caught: 3 } // sortes d'évaluation de la ROM

const mythical = (n: number): boolean => !!gameDex.species.get(speciesId(n) ?? '').tags?.includes('Mythical')

/** Comptes d'une sorte : montré au joueur, sans les monstres fabuleux, et si la collection est complète sans eux. */
export function dexState(kind: number, dex: SaveData['dex'], unova: readonly number[]): { count: number; plain: number; done: boolean } {
  const got = new Set(kind === KINDS.seen ? dex.seen : dex.caught)
  const list = kind === KINDS.national ? Array.from({ length: NATIONAL }, (_, i) => i + 1) : unova
  const needed = list.filter((n) => !mythical(n))
  const plain = needed.filter((n) => got.has(n)).length
  return { count: list.filter((n) => got.has(n)).length, plain, done: needed.length > 0 && plain === needed.length }
}

/** Phrase, compte et son du juge (which : 0, 1, 2). */
export function dexVerdict(kind: number, which: number, state: ReturnType<typeof dexState>, t: DexScales): number {
  if (which === 1) return state.count
  const lines = kind === KINDS.national ? t.national : kind === KINDS.seen ? t.unovaSeen : t.unovaCaught
  const sounds = kind === KINDS.national ? t.nationalJingles : t.unovaJingles
  if (state.done) return which === 0 ? lines.rest + 1 : sounds.rest
  return which === 0 ? onScale(lines, state.count) : onScale(sounds, state.plain)
}

/** Les espèces qu'on peut pêcher cette saison dans les zones du concours. */
export function contestFish(rom: NdsRom, season: number): number[] {
  const out = new Set<number>()
  for (const zone of readFishingContest(rom)) {
    const t = gen5Wild(rom, zone, season)
    for (const s of [...(t?.fish?.slots ?? []), ...(t?.fishRipple?.slots ?? [])]) if (s.species) out.add(s.species)
  }
  return [...out]
}

/** null : la question n'est pas de ce sujet. `write` : la partie doit être enregistrée. */
export async function unysCheckAsk([kind, x, y, z, ...more]: number[], save: SaveData, rom: () => Promise<NdsRom | null>, write: () => Promise<unknown>): Promise<number | null> {
  if (kind === ASK.dexDone || kind === ASK.dexEval) {
    const state = dexState(x, save.dex, (await unysRegionalDex()) ?? [])
    if (kind === ASK.dexDone) return state.done ? 1 : 0
    const open = await rom()
    return open ? dexVerdict(x, y, state, readDexScales(open)) : 0
  }
  if (kind === ASK.spot) return unysSpotGift()
  if (kind === ASK.hollow) return unysHollowAsk([x, y, z, ...more], save, rom, write)
  if (kind === ASK.fishing) {
    const open = await rom()
    const list = open ? contestFish(open, unysSeason()) : []
    return list[Math.floor(Math.random() * list.length)] ?? 0
  }
  if (kind === ASK.steps) {
    if (x === STEPS.get) return save.unysSteps?.count ?? 0
    save.unysSteps = x === STEPS.start ? { count: 0, on: true } : { count: save.unysSteps?.count ?? 0, on: false }
    await write()
    return 0
  }
  if (kind === ASK.boat) return boatAsk(x, y, z, save, async () => { const open = await rom(); return open ? readBoat(open) : null }, write)
  if (kind === ASK.boatRoom) return save.unysBoat ? boatRoom(save.unysBoat, x, y, z) : 0
  if (kind === ASK.gymTeam) return save.unysGymTeams?.[x]?.length ?? 0
  return null
}

/** Nom du n-ième monstre de l'équipe qui a gagné ce Badge ('' : aucun). */
export async function gymName(save: SaveData, badge: number, rank: number): Promise<string> {
  const n = save.unysGymTeams?.[badge]?.[rank]
  return n ? (await loadGameNames())?.species[n] ?? gameDex.species.get(speciesId(n) ?? '').name : ''
}

/** Badge gagné : l'équipe du moment (sans les œufs) est gardée, une fois. */
export function keepGymTeam(save: SaveData, badge: number): void {
  const team = save.party.filter((m) => m.egg === undefined).map((m) => gameDex.species.get(m.species).num)
  const all = (save.unysGymTeams ??= {})
  all[badge] ??= team
}

/** Un pas : vrai si le podomètre tourne (la partie est alors à enregistrer). */
export function unysPedometer(save: SaveData): boolean {
  const boat = boatStep(save) // la croisière compte aussi les pas
  if (!save.unysSteps?.on) return boat
  save.unysSteps.count = Math.min(0xffff, save.unysSteps.count + 1)
  return true
}

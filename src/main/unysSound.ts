// Son des parties d'Unys : répond au lecteur audio de l'écran avec la musique, les bruitages et les cris de la
// ROM Blanc 2 (mêmes demandes et mêmes réponses que platineSound).
import { gen5SongChoice, type SongChoice } from './nds/gen5/gen5SongTable'
import { GEN4_FIRST_SEQ, type PlatinePcm, type PlatineRequest } from '@shared/gen4Songs'
import { sinnohZone } from '@shared/sinnoh'
import { unysSeason, type UnysSeason } from '@shared/unysSeason'
import { UNYS_ALIAS, UNYS_BATTLE, UNYS_BGM, UNYS_CYCLE_SURF_BGM, UNYS_FIXED_MARKS } from '@shared/unysSongs'
import { renderSong } from './nds/gen4/gen4SongRender'
import { openGen5Sound, type Gen5Sound } from './nds/gen5/gen5Sound'
import { whiteZone } from './nds/gen5/gen5Version'
import { unysZones } from './nds/gen5/unysMap'
import type { NdsRom } from './nds/ndsRom'
import { SONG_BUDGET } from './platineSound'
import { unysAskedForm } from './unysStatic'
import { unysOpened, unysRom } from './unysData'
import { SPOT_SONG, unysSpotBattle } from './unysSpots'
import { unysTrainerId, unysTrainerMusic } from './unysTrainers'

export interface UnysSoundDeps {
  rom: () => Promise<NdsRom | null>
  season: () => UnysSeason
  /** Chemin de la ROM servie : les musiques sont alors rendues dans le fil du son. */
  path?: () => Promise<string | null>
}

const DEPS: UnysSoundDeps = { rom: unysRom, season: () => unysSeason(), path: async () => (await unysOpened())?.path ?? null }

export function createUnysSound(deps: UnysSoundDeps = DEPS): {
  handle(req: PlatineRequest): Promise<unknown>
  /** Octets de musique gardés, et fin des rendus préparés d'avance (contrôles). */
  cachedBytes(): number
  idle(): Promise<unknown>
} {
  let opened: { rom: NdsRom; sound: Gen5Sound | null } | null = null
  const songs = new Map<number, { pcm: Promise<PlatinePcm | null>; bytes: number }>()
  let queue: Promise<unknown> = Promise.resolve()

  const sound = async (): Promise<Gen5Sound | null> => {
    const rom = await deps.rom()
    if (!rom) return null
    if (opened?.rom !== rom) {
      songs.clear()
      let s: Gen5Sound | null = null
      try {
        s = openGen5Sound(rom)
      } catch (e) {
        console.error('Unys, son illisible :', e)
      }
      opened = { rom, sound: s }
    }
    return opened.sound
  }

  const trim = (): void => {
    let total = 0
    for (const e of songs.values()) total += e.bytes
    for (const [id, e] of songs) {
      if (total <= SONG_BUDGET) break
      if (!e.bytes) continue // encore en cours de rendu
      songs.delete(id)
      total -= e.bytes
    }
  }

  const song = (s: Gen5Sound, id: number): Promise<PlatinePcm | null> => {
    const hit = songs.get(id)
    if (hit) {
      songs.delete(id) // repasse en fin de file
      songs.set(id, hit)
      return hit.pcm
    }
    const entry = { pcm: Promise.resolve(null) as Promise<PlatinePcm | null>, bytes: 0 }
    songs.set(id, entry)
    entry.pcm = (async () => renderSong((await deps.path?.()) ?? null, s, id, true))().then((pcm) => {
      if (!pcm) return null
      entry.bytes = pcm.left.byteLength * 2
      trim()
      return pcm
    })
    return entry.pcm
  }

  // musiques qui vont probablement suivre : rendues l'une après l'autre, sans bloquer les demandes
  const prepare = (s: Gen5Sound, names: (number | string)[]): void => {
    for (const n of names) queue = queue.then(() => song(s, typeof n === 'number' ? n : s.id(n))).catch(() => null)
  }

  const sequence = async (s: Gen5Sound, id: number, loop?: boolean): Promise<PlatinePcm | 'none' | 'unmapped'> => {
    let seq = id
    if (id < GEN4_FIRST_SEQ) {
      const name = UNYS_ALIAS[id]
      if (name === undefined) return 'unmapped'
      seq = s.id(name)
    }
    if (seq < 0 || !s.names[seq]) return 'none'
    if (loop || !s.names[seq].startsWith('SEQ_SE_')) return (await song(s, seq)) ?? 'none'
    const e = s.se(seq)
    return e ? { left: e.left, right: e.right, rate: e.rate, loopStart: -1, loopEnd: -1 } : 'none'
  }

  // musique propre d'un monstre fixe : l'aiguillage du code du jeu, retrouvé une fois par partie
  let choice: { rom: NdsRom; pick: SongChoice | null } | null = null
  const fixedSong = (s: Gen5Sound, rom: NdsRom, species: number, form: number): number | null => {
    if (choice?.rom !== rom) choice = { rom, pick: gen5SongChoice(rom, UNYS_FIXED_MARKS.map((n) => s.id(n)), s.id(UNYS_BATTLE.wild)) }
    return choice.pick?.(species, form) ?? null
  }

  const mapMusic = (s: Gen5Sound, rom: NdsRom, req: Extract<PlatineRequest, { op: 'map' }>): number => {
    const zone = unysZones(rom)[whiteZone(sinnohZone(req.group, req.index))]
    const moving = !!zone && (zone.flags & UNYS_CYCLE_SURF_BGM) !== 0
    if (req.surf && moving) return s.id(UNYS_BGM.surf)
    if (req.special) return req.special
    if (req.bike && moving) return s.id(UNYS_BGM.bike)
    return zone ? zone.music[deps.season()] : -1
  }

  return {
    async handle(req) {
      const s = await sound()
      if (!s) return null
      // `game` : le lecteur repart à zéro quand on change de jeu
      if (req.op === 'info') return { battle: Object.values(UNYS_BATTLE).map((n) => s.id(n)), game: 'unys' }
      if (req.op === 'sound') return sequence(s, req.id, req.loop)
      if (req.op === 'cry') return s.cry(req.num)
      if (req.op === 'map') {
        const id = mapMusic(s, opened!.rom, req)
        prepare(s, [id, UNYS_BATTLE.wild, UNYS_BATTLE.wildWin])
        return id
      }
      const foe = 'trainer' in req && req.trainer !== undefined ? unysTrainerId(req.trainer) : null
      const music = foe === null ? null : unysTrainerMusic(opened!.rom, foe)
      if (req.op === 'encounter') {
        prepare(s, [music?.battle ?? UNYS_BATTLE.trainer, UNYS_BATTLE.trainerWin])
        return music?.eyes ?? s.id(UNYS_BATTLE.eyes)
      }
      const trainer = req.trainer !== undefined
      const victory = s.id(trainer ? (music?.win ?? UNYS_BATTLE.trainerWin) : UNYS_BATTLE.wildWin)
      prepare(s, [victory])
      const fixed = !trainer && req.species !== undefined ? fixedSong(s, opened!.rom, req.species, unysAskedForm()) : null
      // née d'une tache : le thème du monstre fort, sauf pour une espèce qui a le sien
      const strong = !trainer && unysSpotBattle() && (fixed === null || fixed === s.id(UNYS_BATTLE.wild))
      return { battle: strong ? s.id(SPOT_SONG) : (fixed ?? s.id(trainer ? (music?.battle ?? UNYS_BATTLE.trainer) : UNYS_BATTLE.wild)), victory, pinch: s.id(UNYS_BATTLE.pinch) }
    },
    cachedBytes: () => [...songs.values()].reduce((n, e) => n + e.bytes, 0),
    idle: () => queue
  }
}

let shared: ReturnType<typeof createUnysSound> | null = null

/** Réponse au lecteur audio pour une partie d'Unys. */
export const handleUnysSound = (req: PlatineRequest): Promise<unknown> => (shared ??= createUnysSound()).handle(req)

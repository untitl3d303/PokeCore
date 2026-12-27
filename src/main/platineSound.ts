// Son des parties de Sinnoh : répond au lecteur audio de l'écran avec la musique, les bruitages et les cris de la
// ROM Platine. Aucune ROM GBA n'est lue. Hors de Sinnoh, chaque demande rend null et rien ne change.
import {
  GEN4_ALIAS, GEN4_BGM, GEN4_CYCLING_ROAD_ZONE, GEN4_FIRST_SEQ, gen4StoryMusic, isGen4Distortion, isGen4Night,
  type PlatinePcm, type PlatineRequest
} from '@shared/gen4Songs'
import { dsTowerClassOf } from '@shared/sinnohFrontier'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag, sinnohTrainerId } from '@shared/sinnohFlags'
import { JOHTO_ALIAS } from '@shared/johtoSongs'
import { createJohtoSound } from './johtoSound'
import { renderSong } from './nds/gen4/gen4SongRender'
import { openGen4Sound, SOUND_PATH, type Gen4Sound } from './nds/gen4/gen4Sound'
import { isHgss } from './nds/hgss/hgssRom'
import { readDsTrainers } from './nds/gen4/gen4TrainerData'
import type { NdsRom } from './nds/ndsRom'
import { romPathOf } from './romStore'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { dsRegion, isSinnoh, isUnys } from './sinnohPlay'
import { handleUnysSound } from './unysSound'

export const PLATINE_CHANNEL = 'platine:sound'
/** Mémoire gardée pour les musiques déjà rendues (un morceau de 2 minutes ≈ 16 Mo). */
export const SONG_BUDGET = 96 * 1024 * 1024

export interface PlatineDeps {
  active: () => boolean
  rom: () => Promise<NdsRom | null>
  flags: () => Promise<number[]>
  hour: () => number
  /** Chemin de la ROM servie : les musiques sont alors rendues dans un fil à part. */
  path?: () => Promise<string | null>
}

const DEPS: PlatineDeps = {
  active: isSinnoh,
  rom: platinumRom,
  flags: async () => (await loadSave()).story.flags,
  hour: () => new Date().getHours(),
  path: () => romPathOf(dsRegion())
}

export function createPlatineSound(deps: PlatineDeps = DEPS): {
  handle(req: PlatineRequest): Promise<unknown>
  /** Octets de musique gardés, et fin des rendus préparés d'avance (contrôles). */
  cachedBytes(): number
  idle(): Promise<unknown>
} {
  let opened: { rom: NdsRom; sound: Gen4Sound | null } | null = null
  const songs = new Map<number, { pcm: Promise<PlatinePcm | null>; bytes: number }>()
  let queue: Promise<unknown> = Promise.resolve()

  const sound = async (): Promise<Gen4Sound | null> => {
    if (!deps.active()) return null
    const rom = await deps.rom()
    if (!rom) return null
    if (opened?.rom !== rom) {
      songs.clear()
      let s: Gen4Sound | null = null
      try {
        s = openGen4Sound(rom)
      } catch (e) {
        console.error('Sinnoh, son illisible :', e)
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

  const song = (s: Gen4Sound, id: number): Promise<PlatinePcm | null> => {
    const hit = songs.get(id)
    if (hit) {
      songs.delete(id) // repasse en fin de file
      songs.set(id, hit)
      return hit.pcm
    }
    const entry = { pcm: Promise.resolve(null) as Promise<PlatinePcm | null>, bytes: 0 }
    songs.set(id, entry)
    entry.pcm = (async () => renderSong((await deps.path?.()) ?? null, s, id))().then((pcm) => {
      if (!pcm) return null
      entry.bytes = pcm.left.byteLength * 2
      trim()
      return pcm
    })
    return entry.pcm
  }

  // musiques qui vont probablement suivre : rendues l'une après l'autre, sans bloquer les demandes
  const prepare = (s: Gen4Sound, ids: number[]): void => {
    for (const id of ids) queue = queue.then(() => song(s, id)).catch(() => null)
  }

  const sequence = async (s: Gen4Sound, id: number, loop?: boolean): Promise<PlatinePcm | 'none' | 'unmapped'> => {
    let seq = id
    if (id < GEN4_FIRST_SEQ) {
      const name = (isHgss(opened!.rom) ? JOHTO_ALIAS : GEN4_ALIAS)[id]
      if (name === undefined) return 'unmapped'
      seq = s.id(name)
    }
    if (seq < 0 || !s.names[seq]) return 'none'
    if (loop || !s.names[seq].startsWith('SEQ_SE_')) return (await song(s, seq)) ?? 'none'
    const e = s.se(seq)
    return e ? { left: e.left, right: e.right, rate: e.rate, loopStart: -1, loopEnd: -1 } : 'none'
  }

  const trainer = (rom: NdsRom, id: number): { cls: number; double: boolean } | null => {
    const n = sinnohTrainerId(id)
    if (n === null) return null
    const cls = dsTowerClassOf(n) // Tour de Combat : la classe suffit
    return cls === undefined ? (readDsTrainers(rom).trainers[n] ?? null) : { cls, double: false }
  }

  const mapMusic = async (s: Gen4Sound, req: Extract<PlatineRequest, { op: 'map' }>): Promise<number> => {
    const zone = sinnohZone(req.group, req.index)
    const hour = deps.hour()
    if (req.surf && !isGen4Distortion(zone)) return s.id(GEN4_BGM.surf)
    if (req.special) return req.special
    if (req.bike) return s.id(zone === GEN4_CYCLING_ROAD_ZONE ? GEN4_BGM.cyclingRoad : GEN4_BGM.bike)
    const flags = new Set(await deps.flags())
    const story = gen4StoryMusic(zone, (f) => flags.has(sinnohFlag(f)), isGen4Night(hour))
    return story ? s.id(story) : s.zoneMusic(zone, hour)
  }

  const johto = createJohtoSound({ flags: () => deps.flags(), hour: () => deps.hour(), trainer }, prepare)

  return {
    async handle(req) {
      const s = await sound()
      if (!s) return null
      const rom = opened!.rom
      if (isHgss(rom) && req.op !== 'sound' && req.op !== 'cry') return johto(rom, s, req)
      if (req.op === 'info') {
        // bruitages courts : rendus d'avance pour partir sans délai
        const battle = [...s.tables.battle, ...s.tables.eyes.values()]
        for (const c of [undefined, 62, 63, 69, 65, 73, 86, 97, 2]) battle.push(c === undefined ? s.id('SEQ_WINPOKE') : s.trainerMusic(c).victory)
        return { battle: [...new Set(battle)] }
      }
      if (req.op === 'sound') return sequence(s, req.id, req.loop)
      if (req.op === 'map') {
        const id = await mapMusic(s, req)
        prepare(s, [id, s.wildMusic(0), s.id('SEQ_WINPOKE')])
        return id
      }
      if (req.op === 'cry') return s.cry(req.num)
      if (req.op === 'encounter') {
        const t = trainer(rom, req.trainer)
        if (!t) return null
        const m = s.trainerMusic(t.cls, t.double)
        prepare(s, [m.battle, m.victory])
        return m.encounter
      }
      const t = req.trainer === undefined ? null : trainer(rom, req.trainer)
      if (req.trainer !== undefined) {
        const m = s.trainerMusic(t?.cls ?? 0, t?.double)
        prepare(s, [m.victory])
        return { battle: m.battle, victory: m.victory }
      }
      return { battle: s.wildMusic(req.species ?? 0), victory: s.id('SEQ_WINPOKE') }
    },
    cachedBytes: () => [...songs.values()].reduce((n, e) => n + e.bytes, 0),
    idle: () => queue
  }
}

let shared: ReturnType<typeof createPlatineSound> | null = null
/** La même réponse que l'écran reçoit, pour la préparation du premier combat (battleWarm.ts). */
export const handlePlatineSound = (req: PlatineRequest): Promise<unknown> => (isUnys() ? handleUnysSound(req) : (shared ??= createPlatineSound()).handle(req))

export function registerPlatineSound(ipc: { handle(channel: string, f: (e: unknown, req: PlatineRequest) => unknown): void }): void {
  ipc.handle(PLATINE_CHANNEL, (_e, req) => handlePlatineSound(req))
}

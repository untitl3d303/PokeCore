// Son des parties de Sinnoh : répond au lecteur audio de l'écran avec la musique, les bruitages et les cris de la
// ROM Platine. Aucune ROM GBA n'est lue. Hors de Sinnoh, chaque demande rend null et rien ne change.
import {
  GEN4_ALIAS, GEN4_BGM, GEN4_CYCLING_ROAD_ZONE, GEN4_FIRST_SEQ, gen4StoryMusic, isGen4Distortion, isGen4Night,
  type BattleSongs, type PlatinePcm, type PlatineRequest
} from '@shared/gen4Songs'
import { dsTowerClassOf } from '@shared/sinnohFrontier'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag, sinnohTrainerId } from '@shared/sinnohFlags'
import { JOHTO_ALIAS } from '@shared/johtoSongs'
import { createDsSongs, HEAD_SEC } from './dsSongs'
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
  const songs = createDsSongs<Gen4Sound>(async (s, id, early) => renderSong((await deps.path?.()) ?? null, s, id, false, HEAD_SEC, early))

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

  const { prepare } = songs

  const sequence = async (s: Gen4Sound, id: number, loop?: boolean, head?: boolean): Promise<PlatinePcm | 'none' | 'unmapped'> => {
    let seq = id
    if (id < GEN4_FIRST_SEQ) {
      const name = (isHgss(opened!.rom) ? JOHTO_ALIAS : GEN4_ALIAS)[id]
      if (name === undefined) return 'unmapped'
      seq = s.id(name)
    }
    if (seq < 0 || !s.names[seq]) return 'none'
    if (loop || !s.names[seq].startsWith('SEQ_SE_')) return (await (head ? songs.head(s, seq) : songs.song(s, seq))) ?? 'none'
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

  /** Un combat commence : le début de sa musique part avec la réponse, l'écran n'attend rien d'autre. */
  const withHead = async (req: PlatineRequest): Promise<unknown> => {
    const r = await answer(req)
    if (req.op !== 'battle' || !req.start || !r || !opened?.sound) return r
    const { battle } = r as BattleSongs
    return { ...(r as BattleSongs), head: battle < 0 ? null : await songs.head(opened.sound, battle).catch(() => null) } satisfies BattleSongs
  }

  return {
    handle: withHead,
    cachedBytes: songs.bytes,
    idle: songs.idle
  }

  async function answer(req: PlatineRequest): Promise<unknown> {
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
    if (req.op === 'sound') return sequence(s, req.id, req.loop, req.head)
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
  }
}

let shared: ReturnType<typeof createPlatineSound> | null = null
/** La même réponse que l'écran reçoit, pour la préparation du premier combat (battleWarm.ts). */
export const handlePlatineSound = (req: PlatineRequest): Promise<unknown> => (isUnys() ? handleUnysSound(req) : (shared ??= createPlatineSound()).handle(req))

export function registerPlatineSound(ipc: { handle(channel: string, f: (e: unknown, req: PlatineRequest) => unknown): void }): void {
  ipc.handle(PLATINE_CHANNEL, (_e, req) => handlePlatineSound(req))
}

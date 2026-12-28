// Le son de la ROM Platine : musiques et fanfares (même format que les chansons GBA : Float32 + boucle),
// bruitages (PCM 16 bits, comme ceux des attaques) et cris. Tout est rendu en mémoire à la demande, rien sur disque.
import { GEN4_BGM, GEN4_FANFARE, GEN4_REVERB, GEN4_SE, isGen4Night, trainerEncounterRank, victoryName, wildEncounterRank, type Gen4SeName } from '@shared/gen4Songs'
import { isUnderZone, UNDER_ZONE } from '../../../shared/sinnohUnder'
import { openCries, type Cry } from '../cry'
import type { NdsRom } from '../ndsRom'
import { swavWave } from '../dsSe'
import { parseSbnk, type Bank } from '../sbnk'
import { openSdat } from '../sdat'
import { isHgss } from '../hgss/hgssRom'
import { hgssGen4Tables } from '../hgss/hgssSound'
import { sndTables } from '../sndTables'
import { SongJob, type SongPcm, type SongSource } from '../sseqSong'
import { renderSseq, type RenderedSe } from '../sseq'
import type { Wave } from '../sseqVoice'
import { readGen4MusicTables, type Gen4MusicTables } from './gen4SoundTable'

export const SOUND_PATH = 'data/sound/pl_sound_data.sdat'
/** Gain des musiques (une note au centre sort à moitié par côté sur la console) ; les crêtes sont arrondies. */
export const MUSIC_GAIN = 1.4
const MAX_SONGS = 12
const SLICE_MS = 6

export interface Gen4Sound {
  tables: Gen4MusicTables
  names: string[] // noms des séquences (indice = numéro, celui qu'utilisent les scripts)
  /** Numéro d'une séquence d'après son nom ; -1 si absente. */
  id(name: string): number
  /** Rendu d'une musique ou fanfare, à avancer soi-même (null : numéro inconnu). */
  job(id: number): SongJob | null
  /** Rendu par tranches de quelques millisecondes (le fil reste disponible). */
  song(id: number): Promise<SongPcm | null>
  se(name: Gen4SeName | number): RenderedSe | null
  cry(num: number): Cry | null
  zoneMusic(zone: number, hour: number): number
  wildMusic(species: number, double?: boolean, palPark?: boolean): number
  trainerMusic(classe: number, double?: boolean): { encounter: number; battle: number; victory: number }
}

export function openGen4Sound(rom: NdsRom): Gen4Sound | null {
  const t = sndTables(rom)
  if (!t || !rom.files.has(SOUND_PATH)) return null
  const sd = openSdat(rom, SOUND_PATH)
  const names = sd.names.seq
  const tables = isHgss(rom) ? hgssGen4Tables(rom, names) : readGen4MusicTables(rom, names)
  const ids = new Map<string, number>()
  names.forEach((n, i) => sd.seqs[i] && ids.set(n, i))
  const id = (name: string): number => ids.get(name) ?? -1

  const banks = new Map<number, Bank>()
  const waves = new Map<string, Wave | null>()
  const source = (seq: number): SongSource | null => {
    const s = sd.seqs[seq]
    const bi = s && sd.banks[s.bank]
    if (!s || !bi) return null
    const f = sd.file(s.fileId)
    if (f.length < 0x1c || f.toString('latin1', 0, 4) !== 'SSEQ') return null
    if (!banks.has(s.bank)) banks.set(s.bank, parseSbnk(sd.file(bi.fileId)))
    return {
      data: f.subarray(f.readUInt32LE(0x18)),
      seqVol: s.vol,
      bank: banks.get(s.bank)!,
      wave: (swar, swav) => {
        const arc = bi.waveArcs[swar]
        if (arc == null || arc === 0xffff) return null
        const k = `${arc}:${swav}`
        if (!waves.has(k)) {
          const w = sd.wave(arc, swav)
          waves.set(k, w ? swavWave(w) : null)
        }
        return waves.get(k)!
      }
    }
  }

  const job = (seq: number): SongJob | null => {
    const src = source(seq)
    return src ? new SongJob(t, src, { gain: MUSIC_GAIN, knee: true, reverb: GEN4_REVERB[names[seq]] ?? 0 }) : null
  }

  const songs = new Map<number, Promise<SongPcm | null>>()
  const song = (seq: number): Promise<SongPcm | null> => {
    let p = songs.get(seq)
    if (p) songs.delete(seq) // repasse en fin de file
    else
      p = (async () => {
        const j = job(seq)
        if (!j) return null
        for (;;) {
          const end = performance.now() + SLICE_MS
          let done = false
          while (!done && performance.now() < end) done = j.run(16)
          if (done) return j.result()
          await new Promise((res) => setImmediate(res))
        }
      })()
    songs.set(seq, p)
    if (songs.size > MAX_SONGS) songs.delete(songs.keys().next().value!)
    return p
  }

  const effects = new Map<number, RenderedSe | null>()
  const se = (name: Gen4SeName | number): RenderedSe | null => {
    const seq = typeof name === 'number' ? name : id(GEN4_SE[name])
    if (!effects.has(seq)) {
      const src = source(seq)
      effects.set(seq, src ? renderSseq(t, src) : null)
    }
    return effects.get(seq) ?? null
  }

  const cries = openCries(rom, SOUND_PATH)
  return {
    tables, names, id, job, song, se,
    cry: (num) => cries.cry(num),
    zoneMusic: (zone, hour) => {
      const z = tables.zones[isUnderZone(zone) ? UNDER_ZONE : zone] // blocs du Souterrain : sa musique
      return z ? (isGen4Night(hour) ? z.night : z.day) : -1
    },
    wildMusic: (species, double, palPark) => tables.battle[wildEncounterRank(species, double, palPark)],
    trainerMusic: (classe, double) => ({
      encounter: tables.eyes.get(classe) ?? id('SEQ_EYE_KID'),
      battle: tables.battle[trainerEncounterRank(classe, double)],
      victory: id(victoryName(classe))
    })
  }
}

/** Numéros des musiques à nom fixe et des fanfares. */
export function gen4FixedSongs(s: Gen4Sound): Record<keyof typeof GEN4_BGM | keyof typeof GEN4_FANFARE | 'victoryWild', number> {
  const entries = Object.entries({ ...GEN4_BGM, ...GEN4_FANFARE, victoryWild: victoryName() }).map(([k, n]) => [k, s.id(n)])
  return Object.fromEntries(entries)
}

// Le son de la ROM Blanc 2 : musiques et fanfares (Float32 + boucle), bruitages et cris (PCM 16 bits).
// Le moteur est celui des autres jeux DS (SongJob, openDsSes, openCries) ; l'archive son garde ses noms,
// les numéros sont donc retrouvés par le nom. Tout est rendu en mémoire à la demande, rien sur disque.
import { openCries, type Cry } from '../cry'
import { openDsSes, swavWave } from '../dsSe'
import { MUSIC_GAIN } from '../gen4/gen4Sound'
import type { NdsRom } from '../ndsRom'
import { parseSbnk, type Bank } from '../sbnk'
import { openSdat } from '../sdat'
import { sndTables } from '../sndTables'
import { SongJob, type SongPcm, type SongSource } from '../sseqSong'
import type { RenderedSe } from '../sseq'
import type { Wave } from '../sseqVoice'

const SLICE_MS = 6

export interface Gen5Sound {
  names: string[] // noms des séquences (indice = numéro, celui des scripts et des zones)
  /** Numéro d'une séquence d'après son nom ; -1 si absente. */
  id(name: string): number
  /** Rendu d'une musique ou fanfare, par tranches de quelques millisecondes (null : numéro inconnu). */
  song(id: number): Promise<SongPcm | null>
  /** Le même rendu, à faire avancer soi-même. */
  job(id: number): SongJob | null
  /** Bruitage joué une fois (null : ce numéro n'est pas un bruitage). */
  se(id: number): RenderedSe | null
  cry(num: number): Cry | null
}

export function openGen5Sound(rom: NdsRom): Gen5Sound | null {
  const t = sndTables(rom)
  const ses = openDsSes(rom)
  if (!t || !ses) return null
  const sd = openSdat(rom)
  const names = sd.names.seq
  const ids = new Map<string, number>()
  names.forEach((n, i) => sd.seqs[i] && ids.set(n, i))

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
    return src && new SongJob(t, src, { gain: MUSIC_GAIN, knee: true })
  }
  const song = async (seq: number): Promise<SongPcm | null> => {
    const j = job(seq)
    if (!j) return null
    for (;;) {
      const end = performance.now() + SLICE_MS
      let done = false
      while (!done && performance.now() < end) done = j.run(16)
      if (done) return j.result()
      await new Promise((res) => setImmediate(res))
    }
  }

  const cries = openCries(rom)
  return { names, id: (name) => ids.get(name) ?? -1, song, job, se: (id) => ses.se(id), cry: (num) => cries.cry(num) }
}

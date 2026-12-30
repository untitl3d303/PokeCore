// Bruitages d'Ultra-Soleil, rendus hors ligne depuis data/sound/niji_sound.bcsar. Un effet d'attaque demande un
// numéro (groupe 12 en haut) : c'est le n-ième son à partir de celui qui s'appelle SE_BT_001.
import { renderSseq } from '../nds/sseq'
import type { SndTables } from '../nds/sndTables'
import type { Wave } from '../nds/sseqVoice'
import { openBcsar, type Bcsar } from './bcsar'
import { parseCbnk, type Zone } from './cbnk'
import { toSseq } from './cseq'
import { decodeCwav } from './cwav'

export interface Sfx {
  rate: number
  left: Int16Array
  right: Int16Array
  loop: boolean
}

// Courbes du lecteur de la console (la 3DS ne les garde pas en tables lisibles) : volume en dixièmes de dB,
// quart de sinus du vibrato, et les dix-neuf attaques les plus vives (approchées, supposé).
const TABLES: SndTables = {
  decibel: Int16Array.from({ length: 128 }, (_, v) => (v === 0 ? -32768 : Math.max(-723, Math.round(400 * Math.log10(v / 127))))),
  attack: Uint8Array.from({ length: 19 }, (_, i) => i * 8),
  sine: Int8Array.from({ length: 33 }, (_, i) => Math.round(127 * Math.sin((i / 32) * (Math.PI / 2))))
}

export interface SfxBank {
  archive: Bcsar
  /** numéro d'effet (ou nom porté par la séquence) -> numéro de son, null si inconnu */
  find(effect: number | string): number | null
  render(sound: number): Sfx | null
}

export function openSfx(bytes: Buffer): SfxBank {
  const archive = openBcsar(bytes)
  const names = new Map<string, number>()
  for (let i = 0; i < archive.count; i++) for (const name of archive.label(i)) if (!names.has(name)) names.set(name, i)
  const base = names.get('SE_BT_001')
  return {
    archive,
    find(effect) {
      if (typeof effect === 'string') return names.get(effect) ?? null
      const sound = base === undefined ? null : base + (effect & 0xffff)
      return sound !== null && archive.sound(sound) ? sound : null
    },
    render(index) {
      const entry = archive.sound(index)
      const bank = entry && archive.bank(entry.bank)
      if (!entry || !bank) return null
      const instruments = parseCbnk(bank)
      const zones: Zone[] = []
      const waves: (Wave | null)[] = []
      const f = entry.file
      const data = f.subarray(f.readUInt32LE(24) + 8, f.readUInt32LE(24) + f.readUInt32LE(28))
      const out = renderSseq(TABLES, {
        data: toSseq(data, entry.start),
        start: entry.start,
        seqVol: entry.volume,
        bank: (program, note) => {
          const z = instruments(program, note)
          if (!z) return null
          zones.push(z)
          return { type: 1, swav: zones.length - 1, swar: 0, baseNote: z.key, attack: z.attack, decay: z.decay, sustain: z.sustain, release: z.release, pan: z.pan }
        },
        wave: (_, n) => {
          const z = zones[n]
          const raw = archive.wave(z.arc, z.wave)
          const wave = raw && decodeCwav(raw)
          if (!wave) return (waves[n] = null)
          const gain = z.volume / 127
          const pcm = gain === 1 ? wave.pcm : wave.pcm.map((v) => v * gain)
          return (waves[n] = { pcm, rate: wave.rate * z.pitch, loopStart: wave.loopStart })
        }
      })
      // une note tenue sur une onde qui boucle ne finit jamais : le rendu est alors coupé à 8 s par le lecteur
      return { rate: out.rate, left: out.left, right: out.right, loop: out.loop || out.left.length >= out.rate * 7.9 }
    }
  }
}

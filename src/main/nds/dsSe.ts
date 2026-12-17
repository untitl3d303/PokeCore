// Bruitages de la ROM DS (séquences SEQ_SE_* de l'archive son), rendus en mémoire à la demande (rien sur disque).
// Le numéro est celui des scripts d'animation (commande 52) : indice direct dans la liste des séquences.
import { openSdat, decodeSwav, type Sdat, type Swav } from './sdat'
import { parseSbnk, type Bank } from './sbnk'
import { renderSseq, type RenderedSe } from './sseq'
import { sndTables } from './sndTables'
import type { Wave } from './sseqVoice'
import type { NdsRom } from './ndsRom'

export interface DsSes { se(id: number): RenderedSe | null }

/** Échantillon DS -> PCM 16 bits et début de boucle en échantillons (positions de l'en-tête en mots de 4 octets). */
export function swavWave(w: Swav): Wave {
  const pcm = decodeSwav(w)
  const perWord = w.type === 0 ? 4 : w.type === 1 ? 2 : 8
  const head = w.type === 2 ? 1 : 0 // ADPCM : 1er mot = en-tête
  const loopStart = w.loop ? Math.max(0, (w.loopStart - head) * perWord) : -1
  return { pcm, rate: w.rate, loopStart }
}

const MAX_CACHE = 48

export function openDsSes(rom: NdsRom): DsSes | null {
  const t = sndTables(rom)
  if (!t) return null
  let sd: Sdat
  try {
    sd = openSdat(rom)
  } catch {
    return null
  }
  const banks = new Map<number, Bank>()
  const cache = new Map<number, RenderedSe | null>()

  const render = (id: number): RenderedSe | null => {
    const s = sd.seqs[id]
    const bi = s && sd.banks[s.bank]
    if (!s || !bi || !/^SEQ_SE_/.test(sd.names.seq[id] ?? 'SEQ_SE_')) return null
    const f = sd.file(s.fileId)
    if (f.length < 0x1c || f.toString('latin1', 0, 4) !== 'SSEQ') return null
    const data = f.subarray(f.readUInt32LE(0x18))
    if (!banks.has(s.bank)) banks.set(s.bank, parseSbnk(sd.file(bi.fileId)))
    const waves = new Map<string, Wave | null>()
    return renderSseq(t, {
      data, seqVol: s.vol, bank: banks.get(s.bank)!,
      wave: (swar, swav) => {
        const k = `${swar}:${swav}`
        if (!waves.has(k)) {
          const arc = bi.waveArcs[swar]
          const w = arc == null || arc === 0xffff ? null : sd.wave(arc, swav)
          waves.set(k, w ? swavWave(w) : null)
        }
        return waves.get(k)!
      }
    })
  }

  return {
    se(id) {
      if (!Number.isInteger(id) || id < 0 || id >= sd.seqs.length) return null
      if (!cache.has(id)) {
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!)
        cache.set(id, render(id))
      }
      return cache.get(id) ?? null
    }
  }
}

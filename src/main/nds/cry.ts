// Cris des monstres 1..649 de la ROM DS, décodés à la demande (rien n'est écrit sur disque).
// Correspondance : l'espèce n joue la banque n (et l'archive de vagues n), dans Blanc 2 comme dans Platine.
// Vérifié : le code de Blanc 2 prend l'archive de vagues de même numéro que l'espèce (table à part pour quelques formes,
// rangées après) ; de 1 à 493 le contenu des cris de Blanc 2 et de Platine concorde espèce par espèce, et de 1 à 386
// avec ceux de la GBA. Les noms des banques ne servent pas : ils sont mélangés (BANK_PMWB_xxx dans Blanc 2,
// BANK_PVnnn à partir de 387 dans Platine).
// Chaque banque : une archive de vagues (1 échantillon), un instrument. Séquence commune « SEQ_PV » :
// note 60, vélocité 127, volume de piste 127, durée libre.
// Appliqué : note de base de l'instrument contre note jouée (hauteur) ; volume de séquence ; vélocité.
// Ignoré : enveloppe (attaque 127 = immédiate, relâchement court), panoramique, boucle (cri joué une fois).
import { openSdat, decodeSwav, type Sdat } from './sdat'
import type { NdsRom } from './ndsRom'

export interface Cry { rate: number; pcm: Int16Array }
export interface Cries { cry(num: number): Cry | null }

const SEQ_NOTE = 60
const SEQ_VELOCITY = 127
const SEQ_TRACK_VOL = 127

/** `path` : archive sonore de Platine (même format, cris jusqu'à 493) ; par défaut celle de Blanc 2 (jusqu'à 649). */
export function openCries(rom: NdsRom, path?: string): Cries {
  const sd: Sdat = openSdat(rom, path)
  const last = path ? 493 : 649
  const seqVol = (() => {
    const i = sd.names.seq.indexOf('SEQ_PV')
    return i >= 0 && sd.seqs[i] ? sd.seqs[i]!.vol : 127
  })()
  const gain = (seqVol / 127) * (SEQ_TRACK_VOL / 127) * (SEQ_VELOCITY / 127)
  const cache = new Map<number, Cry | null>()

  const decode = (num: number): Cry | null => {
    const bank = sd.banks[num]
    if (!bank) return null
    const b = sd.file(bank.fileId)
    if (b.length < 0x40 || b.toString('latin1', 0, 4) !== 'SBNK' || b.readUInt32LE(0x38) < 1) return null
    // premier instrument : type(1) + décalage(2) ; type 1..3 = échantillon unique
    const type = b[0x3c]
    const off = b.readUInt16LE(0x3d)
    if (type < 1 || type > 3 || off + 10 > b.length) return null
    const swav = b.readUInt16LE(off)
    const swar = b.readUInt16LE(off + 2)
    const baseNote = b[off + 4]
    const arc = bank.waveArcs[swar]
    if (arc == null || arc === 0xffff) return null
    const w = sd.wave(arc, swav)
    if (!w) return null
    const raw = decodeSwav(w)
    const pcm = new Int16Array(raw.length)
    for (let i = 0; i < raw.length; i++) pcm[i] = Math.round(raw[i] * gain)
    return { rate: Math.round(w.rate * Math.pow(2, (SEQ_NOTE - baseNote) / 12)), pcm }
  }

  return {
    cry(num) {
      if (!Number.isInteger(num) || num < 1 || num > last) return null
      if (!cache.has(num)) cache.set(num, decode(num))
      return cache.get(num) ?? null
    }
  }
}

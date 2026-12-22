// Cris des monstres 1..649 de la ROM DS, décodés à la demande (rien n'est écrit sur disque).
// Correspondance : espèces 1..493 = banque « BANK_PVnnn ». Espèces 494..649 = banques « BANK_PMWB_xxx » dans
// l'ordre de l'archive (l'espèce 494 = 1re, 495 = 2e...) : les numéros xxx sont mélangés mais l'ordre suit
// le numéro national (déduit, non vérifié à l'oreille : 156 banques pour 156 espèces, lignées consécutives).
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

/**
 * `path` : archive sonore de Platine (même format) ; par défaut celle de Blanc 2.
 * Dans Platine la banque n est celle de l'espèce n : ses noms BANK_PVnnn suivent un ordre interne à partir de 387.
 */
export function openCries(rom: NdsRom, path?: string): Cries {
  const sd: Sdat = openSdat(rom, path)
  const bankOf = new Map<number, number>() // numéro d'espèce -> indice de banque
  const last = sd.names.bank.indexOf('BANK_PV493')
  if (path) for (let n = 1; n <= 493; n++) if (sd.banks[n]) bankOf.set(n, n)
  if (!path) sd.names.bank.forEach((n, i) => {
    const m = /^BANK_PV(\d{3})$/.exec(n)
    if (m && sd.banks[i]) bankOf.set(Number(m[1]), i)
  })
  let next = 494
  for (let i = last + 1; !path && i < sd.names.bank.length && next <= 649; i++) {
    if (/^BANK_PMWB_\d+$/.test(sd.names.bank[i]) && sd.banks[i]) bankOf.set(next++, i)
  }
  const seqVol = (() => {
    const i = sd.names.seq.indexOf('SEQ_PV')
    return i >= 0 && sd.seqs[i] ? sd.seqs[i]!.vol : 127
  })()
  const gain = (seqVol / 127) * (SEQ_TRACK_VOL / 127) * (SEQ_VELOCITY / 127)
  const cache = new Map<number, Cry | null>()

  const decode = (num: number): Cry | null => {
    const bi = bankOf.get(num)
    if (bi == null) return null
    const bank = sd.banks[bi]!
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
      if (!Number.isInteger(num) || num < 1 || num > 649) return null
      if (!cache.has(num)) cache.set(num, decode(num))
      return cache.get(num) ?? null
    }
  }
}

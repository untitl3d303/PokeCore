// Banque d'instruments DS (SBNK) : programme + note -> région à jouer (échantillon, onde carrée ou bruit, enveloppe).
// En-tête 0x38 : nombre d'instruments ; 0x3C : 4 octets par instrument (type, décalage u16, 0).
// Types : 1 échantillon, 2 onde carrée (PSG, rapport cyclique), 3 bruit, 16 batterie (plage de notes), 17 partage de clavier.
// Région (10 octets) : échantillon u16, archive u16 (0..3 de la banque), note de base, attaque, déclin, maintien, relâchement, pan.

export interface Region {
  type: 1 | 2 | 3 // échantillon, carré, bruit
  swav: number // n° d'échantillon (carré : rapport cyclique 0..7)
  swar: number // archive de la banque (0..3)
  baseNote: number
  attack: number
  decay: number
  sustain: number
  release: number
  pan: number // 0..127, 64 = centre
}

export type Bank = (program: number, note: number) => Region | null

function region(b: Uint8Array, type: number, o: number): Region | null {
  if (type < 1 || type > 3 || o + 10 > b.length) return null
  return {
    type: type as 1 | 2 | 3,
    swav: b[o] | (b[o + 1] << 8),
    swar: b[o + 2] | (b[o + 3] << 8),
    baseNote: b[o + 4], attack: b[o + 5], decay: b[o + 6], sustain: b[o + 7], release: b[o + 8], pan: b[o + 9]
  }
}

export function parseSbnk(b: Uint8Array): Bank {
  if (b.length < 0x3c || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'SBNK') return () => null
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const count = dv.getUint32(0x38, true)
  return (program, note) => {
    if (program < 0 || program >= count || 0x3c + program * 4 + 3 > b.length) return null
    const type = b[0x3c + program * 4]
    const off = dv.getUint16(0x3c + program * 4 + 1, true)
    if (type >= 1 && type <= 3) return region(b, type, off)
    if (type === 16) {
      // batterie : note basse, note haute, puis 12 octets par note (type u16 + région)
      const lo = b[off], hi = b[off + 1]
      if (note < lo || note > hi) return null
      const e = off + 2 + (note - lo) * 12
      return e + 12 <= b.length ? region(b, b[e], e + 2) : null
    }
    if (type === 17) {
      // partage de clavier : 8 notes hautes (0 = fin), puis 12 octets par zone
      for (let i = 0; i < 8; i++) {
        const top = b[off + i]
        if (!top) break
        if (note <= top) {
          const e = off + 8 + i * 12
          return e + 12 <= b.length ? region(b, b[e], e + 2) : null
        }
      }
    }
    return null
  }
}

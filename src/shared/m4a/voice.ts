import type { M4aRom } from './rom'

// Voix (instruments) d'un groupe de voix : entrées de 12 octets.
//  octet 0 : type (bas 3 bits : 0 échantillon, 1-2 carré, 3 onde, 4 bruit ; 0x08 fréquence fixe ; 0x20 échantillon compressé ;
//            0x40 clavier partagé ; 0x80 batterie), octet 1 : touche de base, octet 2 : durée, octet 3 : panoramique/balayage,
//  +4 : pointeur (échantillon, forme d'onde, groupe de voix) ou valeur (rapport cyclique, type de bruit), +8..+11 : A D S R.
export const TYPE_FIXED = 0x08
/** échantillon joué à l'envers, de la fin vers le début, sans boucle (ex. porte coulissante, son 18) */
export const TYPE_REV = 0x10
export const TYPE_CMP = 0x20
export const TYPE_SPLIT = 0x40
export const TYPE_RHYTHM = 0x80

export interface Tone {
  type: number
  key: number
  length: number
  pan: number
  /** décalage du champ +4 (pointeur converti, ou -1) */
  ptr: number
  /** valeur brute du champ +4 */
  raw: number
  a: number
  d: number
  s: number
  r: number
  /** décalage de l'entrée dans la ROM */
  at: number
}

export function readTone(rom: M4aRom, o: number): Tone {
  return {
    type: rom.u8(o),
    key: rom.u8(o + 1),
    length: rom.u8(o + 2),
    pan: rom.u8(o + 3),
    ptr: rom.ptr(o + 4),
    raw: rom.u32(o + 4),
    a: rom.u8(o + 8),
    d: rom.u8(o + 9),
    s: rom.u8(o + 10),
    r: rom.u8(o + 11),
    at: o
  }
}

export interface Sample {
  data: Float32Array
  /** fréquence d'échantillonnage à la touche 60 */
  rate: number
  loop: boolean
  loopStart: number
}

const DELTA = [0, 1, 4, 9, 16, 25, 36, 49, -64, -49, -36, -25, -16, -9, -4, -1]

/** Décode un échantillon (en-tête de 16 octets : type, état, fréquence*1024, début de boucle, taille). */
export function readSample(rom: M4aRom, o: number): Sample | null {
  if (o < 0 || o + 16 > rom.bytes.length) return null
  const type = rom.u16(o)
  const status = rom.u16(o + 2)
  const rate = rom.u32(o + 4) / 1024
  const loopStart = rom.u32(o + 8)
  const size = rom.u32(o + 12)
  if (size === 0 || size > 0x400000 || rate < 1000 || rate > 200000) return null
  const data = new Float32Array(size)
  if (type === 1) {
    // compressé (cris) : blocs de 33 octets = 64 échantillons ; 1er octet = valeur de départ, puis 64 écarts de 4 bits
    let p = o + 16
    let n = 0
    while (n < size) {
      let s = rom.s8(p)
      data[n++] = s / 128
      for (let i = 0; i < 63 && n < size; i++) {
        const b = rom.u8(p + 1 + (i >> 1))
        s += DELTA[i & 1 ? b & 15 : b >> 4]
        data[n++] = s / 128
      }
      p += 33
    }
  } else {
    for (let i = 0; i < size; i++) data[i] = rom.s8(o + 16 + i) / 128
  }
  return { data, rate, loop: (status & 0xc000) !== 0, loopStart: Math.min(loopStart, size - 1) }
}

/** Copie retournée d'un échantillon (voix TYPE_REV du moteur m4a : lecture de la fin vers le début, jamais de boucle). */
export function reversedSample(s: Sample): Sample {
  return { data: s.data.slice().reverse(), rate: s.rate, loop: false, loopStart: 0 }
}

/** Échantillon d'un cri : entrée de la table des cris -> échantillon décodé. */
export function readCry(rom: M4aRom, tableStart: number, index: number): { sample: Sample; tone: Tone } | null {
  const tone = readTone(rom, tableStart + index * 12)
  if (tone.ptr < 0) return null
  const sample = readSample(rom, tone.ptr)
  return sample ? { sample, tone } : null
}

/** Forme d'onde programmable : 16 octets = 32 valeurs de 4 bits (octet de poids fort d'abord). */
export function readWaveForm(rom: M4aRom, o: number): Float32Array {
  const out = new Float32Array(32)
  for (let i = 0; i < 16; i++) {
    const b = rom.u8(o + i)
    out[i * 2] = ((b >> 4) - 7.5) / 7.5
    out[i * 2 + 1] = ((b & 15) - 7.5) / 7.5
  }
  return out
}

export interface ResolvedVoice {
  tone: Tone
  /** touche utilisée pour la hauteur */
  key: number
  /** panoramique imposé par la batterie (-64..63) ou null */
  pan: number | null
}

/** Choisit la voix à jouer pour une touche : clavier partagé (indexé par une table de 128 octets) et batterie (indexée par la touche). */
export function resolveVoice(rom: M4aRom, group: number, voice: number, key: number, depth = 0): ResolvedVoice | null {
  const tone = readTone(rom, group + voice * 12)
  if (tone.type & TYPE_RHYTHM && depth === 0 && tone.ptr >= 0) {
    const sub = readTone(rom, tone.ptr + key * 12)
    if (sub.type & (TYPE_RHYTHM | TYPE_SPLIT)) return null
    return { tone: sub, key: sub.key, pan: sub.pan & 0x80 ? (sub.pan & 0x7f) - 64 : null }
  }
  if (tone.type & TYPE_SPLIT && depth === 0 && tone.ptr >= 0) {
    const table = rom.ptr(tone.at + 8)
    if (table < 0) return null
    const t = readTone(rom, tone.ptr + rom.u8(table + key) * 12)
    if (t.type & (TYPE_RHYTHM | TYPE_SPLIT)) return null
    return { tone: t, key, pan: null }
  }
  return { tone, key, pan: null }
}

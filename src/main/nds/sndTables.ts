// Tables du lecteur son de la DS, trouvées par leur forme dans le code ARM7 de la ROM (aucune adresse en dur) :
// - décibels : 128 valeurs s16 (dixièmes de dB) de -32768 (silence) à 0, croissantes : volume, vélocité, maintien ;
// - attaque : 19 octets croissants depuis 0 (attaques 109..127, plus rapides) ;
// - sinus : 33 octets de 0 à 127 (quart de période du vibrato).
import type { NdsRom } from './ndsRom'

export interface SndTables {
  decibel: Int16Array // 128
  attack: Uint8Array // 19
  sine: Int8Array // 33
}

function findDecibel(b: Buffer): Int16Array | null {
  const found: number[] = []
  for (let i = 0; i + 256 <= b.length; i += 2) {
    if (b.readInt16LE(i) !== -32768 || b.readInt16LE(i + 254) !== 0) continue
    let ok = b.readInt16LE(i + 2) > -1000
    for (let k = 2; ok && k < 128; k++) ok = b.readInt16LE(i + 2 * k) > b.readInt16LE(i + 2 * k - 2)
    if (ok) found.push(i)
  }
  if (found.length !== 1) return null
  return Int16Array.from({ length: 128 }, (_, k) => b.readInt16LE(found[0] + 2 * k))
}

// Attaque : la suite doit rejoindre 0xFF - a (attaques < 109) sans saut : dernière valeur entre 0x80 et 0x93.
function findAttack(b: Buffer): Uint8Array | null {
  const found: number[] = []
  for (let i = 0; i + 19 <= b.length; i++) {
    if (b[i] !== 0 || b[i + 1] !== 1 || b[i + 18] < 0x80 || b[i + 18] > 0x93) continue
    let ok = true
    for (let k = 1; ok && k < 19; k++) ok = b[i + k] > b[i + k - 1]
    if (ok) found.push(i)
  }
  return found.length === 1 ? Uint8Array.from(b.subarray(found[0], found[0] + 19)) : null
}

function findSine(b: Buffer): Int8Array | null {
  const found: number[] = []
  for (let i = 0; i + 33 <= b.length; i++) {
    if (b[i] !== 0 || b[i + 32] !== 127 || b[i + 31] !== 127) continue
    let ok = b[i + 1] > 0 && b[i + 1] < 12
    for (let k = 1; ok && k < 33; k++) ok = b[i + k] >= b[i + k - 1] && b[i + k] - b[i + k - 1] <= 8
    if (ok) found.push(i)
  }
  return found.length === 1 ? Int8Array.from(b.subarray(found[0], found[0] + 33)) : null
}

let cached: { rom: NdsRom; t: SndTables | null } | null = null

/** Tables du son de la ROM, ou null si l'une manque (lecteur de séquences indisponible). */
export function sndTables(rom: NdsRom): SndTables | null {
  if (cached?.rom === rom) return cached.t
  const h = rom.read(0, 0x40)
  const arm7 = rom.read(h.readUInt32LE(0x30), h.readUInt32LE(0x3c))
  const decibel = findDecibel(arm7), attack = findAttack(arm7), sine = findSine(arm7)
  const t = decibel && attack && sine ? { decibel, attack, sine } : null
  cached = { rom, t }
  return t
}

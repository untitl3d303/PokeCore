import type { M4aRom } from './rom'

// Retrouve les tables du moteur audio par leur structure (aucune adresse codée en dur).

export interface SongTableInfo {
  /** décalage de l'entrée n° 0 (8 octets par entrée : pointeur d'en-tête, joueur de musique, idem) */
  start: number
  count: number
}

/** En-tête de chanson : nombre de pistes, blocs, priorité, réverbération, pointeur du groupe de voix, pointeurs des pistes. */
function validSongHeader(rom: M4aRom, o: number): boolean {
  if (o < 0 || o + 8 > rom.bytes.length) return false
  const n = rom.u8(o)
  if (n === 0) return true // chanson vide (Émeraude : 80 places « mus_dummy » au milieu de la table, groupe de voix quelconque)
  if (n > 16 || !rom.isPtr(rom.u32(o + 4))) return false
  for (let i = 0; i < n; i++) if (!rom.isPtr(rom.u32(o + 8 + 4 * i))) return false
  return true
}

function validSongEntry(rom: M4aRom, o: number): boolean {
  const p = rom.ptr(o)
  return p >= 0 && validSongHeader(rom, p) && rom.u16(o + 4) <= 4 && rom.u16(o + 6) <= 4
}

export function findSongTable(rom: M4aRom, minRun = 200): SongTableInfo | null {
  let best: SongTableInfo | null = null
  for (const phase of [0, 4]) {
    let st = -1
    for (let o = phase; o + 8 <= rom.bytes.length + 8; o += 8) {
      if (o + 8 <= rom.bytes.length && validSongEntry(rom, o)) {
        if (st < 0) st = o
      } else if (st >= 0) {
        const count = (o - st) / 8
        if (count >= minRun && (!best || count > best.count)) best = { start: st, count }
        st = -1
      }
    }
  }
  return best
}

export interface CryTableInfo {
  /** décalage de la première entrée (12 octets : voix de type 0x20 avec pointeur d'échantillon compressé) */
  start: number
  /** nombre de cris normaux (type 0x20) */
  count: number
  /** décalage de la seconde table (cris à l'envers, type 0x30), ou -1 */
  reverseStart: number
}

function validCryEntry(rom: M4aRom, o: number): boolean {
  const t = rom.u8(o)
  if (t !== 0x20 && t !== 0x30) return false
  const w = rom.ptr(o + 4)
  return w >= 0 && rom.u16(w) === 1 && rom.u32(w + 12) > 0 && rom.u32(w + 12) < 0x100000
}

export function findCryTable(rom: M4aRom, minRun = 100): CryTableInfo | null {
  for (const phase of [0, 4, 8]) {
    let st = -1
    for (let o = phase; o + 12 <= rom.bytes.length + 12; o += 12) {
      if (o + 12 <= rom.bytes.length && validCryEntry(rom, o)) {
        if (st < 0) st = o
      } else if (st >= 0) {
        const n = (o - st) / 12
        if (n >= minRun && rom.u8(st) === 0x20) {
          let normal = 0
          while (normal < n && rom.u8(st + normal * 12) === 0x20) normal++
          return { start: st, count: normal, reverseStart: normal < n ? st + normal * 12 : -1 }
        }
        st = -1
      }
    }
  }
  return null
}

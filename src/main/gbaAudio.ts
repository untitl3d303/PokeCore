import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { findCryTable, findSongTable } from '@shared/m4a/find'
import { M4aRom } from '@shared/m4a/rom'
import { readSongHeader } from '@shared/m4a/seq'
import type { AudioIndex } from '@shared/m4a/index'

// Index du son : adresses des tables (retrouvées par leur structure), chansons valides et musique de chaque carte.
// Les échantillons restent dans la ROM du joueur : le rendu les lit par getRomBytes, rien n'est copié ici.
export function extractAudio(r: Reader, mapHeaders: Record<string, number>): AudioIndex | null {
  const rom = new M4aRom(new Uint8Array(r.rom.buffer, r.rom.byteOffset, r.rom.byteLength))
  const songs = findSongTable(rom)
  if (!songs) return null
  const cries = findCryTable(rom)
  const tracks: number[] = []
  const valid: number[] = []
  for (let i = 0; i < songs.count; i++) {
    const h = readSongHeader(rom, rom.ptr(songs.start + i * 8))
    tracks.push(h ? h.tracks : 0)
    if (h && h.tracks > 0) valid.push(i)
  }
  const mapMusic: Record<string, number> = {}
  for (const [k, off] of Object.entries(mapHeaders)) {
    const id = r.u16(off + 0x10)
    if (id < songs.count) mapMusic[k] = id
  }
  return {
    songTable: songs.start,
    songCount: songs.count,
    songTracks: tracks,
    cryTable: cries?.start ?? -1,
    cryCount: cries?.count ?? 0,
    cryReverseTable: cries?.reverseStart ?? -1,
    dexOrder: findDexOrder(r) ?? undefined,
    mapMusic
  }
}

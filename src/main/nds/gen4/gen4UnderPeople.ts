// Habitants du Souterrain : places des marchands (table du module de code, trouvée par sa forme), images et phrases.
import type { ObjectEvent, SpriteSheet } from '@shared/maps'
import { SINNOH_LOOK } from '../../../shared/sinnohLooks'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { readEvents } from './gen4Events'
import { ARCHIVES, readZoneHeaders } from './gen4Maps'
import { npcSheet } from './sinnohSheets'
import { readGen4Text } from './gen4Text'

export interface Vendor { kind: 0 | 1 | 2; x: number; z: number } // 0 décorations, 1 pièges, 2 trésors
const KINDS = [...Array<number>(8).fill(0), ...Array<number>(8).fill(1), ...Array<number>(4).fill(2)]
const cache = new WeakMap<NdsRom, Vendor[]>()

/** 20 fiches (genre, x, z) : 8 + 8 + 4, en cases du Souterrain entier. */
export function underVendors(rom: NdsRom): Vendor[] {
  let out = cache.get(rom)
  if (out) return out
  for (let id = 0; id < overlayCount(rom) && !out; id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + KINDS.length * 6 <= b.length; o += 2) {
      const u = (i: number, k: number): number => b.readUInt16LE(o + i * 6 + k * 2)
      if (!KINDS.every((kind, i) => u(i, 0) === kind && u(i, 1) > 0 && u(i, 1) < 480 && u(i, 2) > 0 && u(i, 2) < 480)) continue
      out = KINDS.map((kind, i) => ({ kind: kind as Vendor['kind'], x: u(i, 1), z: u(i, 2) }))
      break
    }
  }
  cache.set(rom, (out ??= []))
  return out
}

/** Les marchands d'un bloc, avec l'image que la zone donne à ses habitants. */
export function underPeople(rom: NdsRom, block: { x: number; z: number }): { objects: ObjectEvent[]; sprites: Record<number, SpriteSheet> } {
  const here = underVendors(rom).filter((v) => Math.floor(v.x / 32) === block.x && Math.floor(v.z / 32) === block.z)
  const looks = readEvents(rom, readZoneHeaders(rom)[2].events).people.map((p) => p.sprite)
  const look = [...looks].sort((a, b) => looks.filter((l) => l === b).length - looks.filter((l) => l === a).length)[0]
  const sheet = look === undefined ? null : npcSheet(rom, look)
  if (!sheet) return { objects: [], sprites: {} }
  const graphicsId = SINNOH_LOOK + look
  return {
    objects: here.map((v, i) => ({ localId: i + 1, graphicsId, x: v.x % 32, y: v.z % 32, trainer: false, sight: 0, script: 0, movement: 8, range: 0, flag: 0 })),
    sprites: { [graphicsId]: sheet }
  }
}

/** Phrases des habitants (banque 636 de la ROM). */
export function underTalk(rom: NdsRom, i: number, player = ''): string {
  const s = readGen4Text(rom.narc(ARCHIVES.text)[636])[i] ?? ''
  return s.replace(/\{103:[^}]*\}/g, player).replace(/\{ff00:\d+\}|\{\?\w+\}/g, '').replace(/[\r\f]/g, '\n\n').trim()
}

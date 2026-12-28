// Souterrain côté principal : marchands, sphères enterrées, sac des sphères, pièges sous les pieds.
import type { SaveData } from '@shared/mon'
import { underBlockOf } from '../shared/sinnohUnder'
import type { UnderBag, UnderTrap } from '../shared/sinnohUnderDig'
import { grownSize, trapEffect } from '../shared/sinnohUnderLife'
import { tr } from '../shared/lang/tr'
import { digArt, digItemImage } from './nds/gen4/gen4UnderDigArt'
import { digData } from './nds/gen4/gen4UnderDigData'
import { ARCHIVES, readTiles } from './nds/gen4/gen4Maps'
import { underTalk, underVendors } from './nds/gen4/gen4UnderPeople'
import { underBlock, underMatrix } from './nds/gen4/gen4UnderMap'
import type { NdsRom } from './nds/ndsRom'
import { readGen4Text } from './nds/gen4/gen4Text'
import { writeSave } from './saveStore'

const BURIED_MAX = 40
const day = (): number => Math.floor(Date.now() / 86_400_000)
const rand = (n: number): number => (n > 0 ? Math.floor(Math.random() * n) : 0)

export const blockedOf = (rom: NdsRom, zone: number): boolean[] | null => {
  const m = underMatrix(rom)
  const block = m && underBlock(m, zone)
  return block ? readTiles(rom, block.land).map((t) => t.blocked) : null
}

/** Ce que dit le marchand en (x, y), sinon null. Rien ne se vend encore : ses articles ne serviraient à rien. */
export function vendorTalk(rom: NdsRom, zone: number, x: number, y: number): string[] | null {
  const at = underBlockOf(zone)
  const v = underVendors(rom).find((p) => p.x === at.x * 32 + x && p.z === at.z * 32 + y)
  if (!v) return null
  const why = [
    tr('(Ses décorations ne servent que dans une Base Secrète, pas encore là : rien à acheter.)', '(His goods only work in a Secret Base, not here yet: nothing to buy.)'),
    tr('(Ses pièges ne servent que contre des amis, pas encore là : rien à acheter.)', '(His traps only work against friends, not here yet: nothing to buy.)'),
    tr('(Les Sphères ne servent pas encore : garde tes Trésors.)', '(Spheres are no use yet: keep your Treasures.)')
  ][v.kind]
  return [underTalk(rom, v.kind === 2 ? 27 : 0), why, underTalk(rom, 9)]
}

/** La sphère enterrée en (x, y) revient dans le sac, grossie ; null s'il n'y en a pas. */
export async function retrieve(rom: NdsRom, save: SaveData, zone: number, x: number, y: number): Promise<string[] | null> {
  const under = (save.sinnohUnder ??= {})
  const i = under.buried?.findIndex((b) => b.zone === zone && b.cell === y * 32 + x) ?? -1
  if (i < 0) return null
  const d = digData(rom)
  const b = under.buried![i]
  if ((under.spheres?.length ?? 0) >= BURIED_MAX) return [d.text(83)]
  const size = grownSize(b.id, b.size, day() - b.day, rand)
  ;(under.spheres ??= []).push([b.id, size])
  under.buried!.splice(i, 1)
  await writeSave(save)
  return [d.text(75).replace(/\{133:[^}]*\}/, String(size - b.size)), d.text(69, { item: d.name(b.id), size })]
}

export async function bury(rom: NdsRom, save: SaveData, zone: number, slot: number, x: number, y: number): Promise<string[]> {
  const under = (save.sinnohUnder ??= {})
  const d = digData(rom)
  const sphere = under.spheres?.[slot]
  const blocked = blockedOf(rom, zone)
  if (!sphere || !blocked) return []
  if (x < 0 || y < 0 || x > 31 || y > 31 || blocked[y * 32 + x]) return [d.text(60)]
  const buried = (under.buried ??= [])
  if (buried.length >= BURIED_MAX || buried.some((b) => b.zone === zone && b.cell === y * 32 + x) || vendorTalk(rom, zone, x, y)) return [d.text(59)]
  buried.push({ zone, cell: y * 32 + x, id: sphere[0], size: sphere[1], day: day() })
  under.spheres!.splice(slot, 1)
  await writeSave(save)
  return [d.text(58, { item: d.name(sphere[0]), size: sphere[1] })]
}

export function sphereBag(rom: NdsRom, save: SaveData): UnderBag {
  const d = digData(rom)
  digArt(rom)
  const descriptions = readGen4Text(rom.narc(ARCHIVES.text)[628])
  return {
    spheres: (save.sinnohUnder?.spheres ?? []).map(([id, size]) => {
      const rec = d.records.find((r) => r.id === id)!
      return { name: `${d.name(id)} ${size}`, desc: (descriptions[61 + id] ?? '').replace(/\n/g, ' '), png: digItemImage(rom, rec) }
    })
  }
}

// Pièges du bloc gardés en mémoire : un pas ne relit la sauvegarde que s'il tombe sur l'un d'eux.
const armed = new Map<number, Set<number>>()

export function armTraps(zone: number, traps: [number, number][]): void {
  armed.set(zone, new Set(traps.map((t) => t[0])))
}

export const isArmed = (zone: number): boolean => armed.has(zone)
export const disarm = (): void => armed.clear()

export async function springTrap(rom: NdsRom, load: () => Promise<SaveData>, zone: number, x: number, y: number): Promise<UnderTrap | null> {
  const cell = y * 32 + x
  if (armed.has(zone) && !armed.get(zone)!.has(cell)) return null
  const save = await load()
  const traps = save.sinnohUnder?.traps?.[zone] ?? []
  armTraps(zone, traps)
  const i = traps.findIndex((t) => t[0] === cell)
  const blocked = blockedOf(rom, zone)
  if (i < 0 || !blocked) return null
  const id = traps[i][1]
  traps.splice(i, 1)
  armTraps(zone, traps)
  await writeSave(save)
  const e = trapEffect(id)
  const step = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[e.dir ?? 'up']
  let n = 0
  while (n < e.tiles) {
    const [nx, ny] = [x + step[0] * (n + 1), y + step[1] * (n + 1)]
    if (nx < 0 || ny < 0 || nx > 31 || ny > 31 || blocked[ny * 32 + nx] || vendorTalk(rom, zone, nx, ny)) break
    n++
  }
  const name = (readGen4Text(rom.narc(ARCHIVES.text)[630])[id] ?? '').replace(/\{[^}]*\}/g, '').trim()
  return { message: digData(rom).text(70, { item: name }), dir: e.dir, tiles: n, stun: e.stun }
}

// Arène d'Ébènelle : la lave, les places de départ, les tables de butée et les images des deux plateformes, lues
// dans la ROM. Tout est retrouvé par sa forme ou par le nom des modèles ; rien d'introuvable = pas de mécanisme
// du tout (la lave ne bloque pas sans les plateformes).
import type { DecorPiece } from '../../../shared/johtoDecor'
import type { DenData, DenPlat } from '../../../shared/johtoDen'
import { posedModel } from '../gen4/gen4Area'
import { readEvents } from '../gen4/gen4Events'
import { readZoneHeaders } from '../gen4/gen4Maps'
import { readZone } from '../gen4/gen4Zone'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { blockOf, modelId, piece, type Block } from './hgssDecor'

const MAGMA = 0x2c // comportement de case de HeartGold (chez Platine, ce numéro veut dire autre chose)
const NAMES = ['gym08lifta', 'gym08liftb']

// La fonction qui pose les trois places de départ : « r1 = valeur » puis rangement, à des décalages fixes.
const STORES: Record<number, number> = { 1: 0x8001, 3: 0x80c1, 5: 0x7302, 7: 0x8041, 9: 0x8101, 11: 0x7341, 13: 0x8081, 15: 0x8141, 16: 0x7382 }

export function denStarts(code: Buffer): DenPlat[] {
  const hw = (i: number): number => code.readUInt16LE(i)
  const fits = (a: number): boolean => Array.from({ length: 17 }, (_, i) => i).every((i) => (STORES[i] ? hw(a + i * 2) === STORES[i] : (hw(a + i * 2) & 0xf800) === 0x2000))
  for (let a = 0; a + 34 <= code.length; a += 2) {
    if (hw(a + 2) !== STORES[1] || !fits(a)) continue
    const v = (i: number): number => code[a + i * 2]
    return [{ x: v(0), y: v(2), rot: v(4) }, { x: v(6), y: v(8), rot: v(10) }, { x: v(12), y: v(14), rot: v(4) }]
  }
  throw new Error('places de départ des plateformes introuvables')
}

/** Tables de butée, autour de la liste des trois modèles (a, b, a). */
export function denStops(code: Buffer, a: number, b: number): Pick<DenData, 'turnStops' | 'edgeStops'> | null {
  const list = Buffer.alloc(12)
  list.writeUInt32LE(a, 0)
  list.writeUInt32LE(b, 4)
  list.writeUInt32LE(a, 8)
  const at = code.indexOf(list)
  if (at < 64 || at + 52 > code.length) return null
  const bytes = (from: number, n: number): number[] => [...code.subarray(from, from + n)]
  const turnStops = [bytes(at + 12, 14), bytes(at + 28, 24)]
  if (turnStops.flat().some((v) => v < 1 || v > 64)) return null
  for (let e = at - 5; e >= at - 56; e--) {
    const edge = bytes(e, 5)
    const other = bytes(e - 4, 4)
    if (edge.slice(0, 4).every((v) => v === 64) && edge[4] < 64 && other[0] === 64 && other.slice(1).every((v) => v > 0 && v < 64))
      return { turnStops, edgeStops: [edge, other] }
  }
  return null
}

function turnedPieces(rom: NdsRom, block: Block, id: number): DecorPiece[] {
  const model = posedModel(rom, block.area, id, 'rest', undefined)
  if (!model) throw new Error('modèle de plateforme illisible')
  return [0, 1, 2, 3].map((rot) => {
    const parts = model.parts.map((part) => {
      const pos = part.pos.slice()
      for (let k = 0; rot && k < pos.length; k += 3) {
        const [x, z] = [part.pos[k], part.pos[k + 2]]
        pos[k] = rot === 1 ? -z : rot === 2 ? -x : z
        pos[k + 2] = rot === 1 ? x : rot === 2 ? -z : -x
      }
      return { ...part, pos }
    })
    const got = piece(rom, block, id, { ...model, parts })
    if (!got) throw new Error('plateforme invisible')
    return got
  })
}

export function johtoDen(rom: NdsRom, zone: number, coords: { x: number; y: number }[]): DenData {
  const header = readZoneHeaders(rom)[zone]
  const map = readZone(rom, header)
  const block = blockOf(rom, zone)
  const ids = NAMES.map((n) => modelId(rom, block.area, n))
  let stops: ReturnType<typeof denStops> = null
  for (let i = 0; !stops && i < overlayCount(rom); i++) stops = denStops(readOverlay(rom, i), ids[0], ids[1])
  if (!stops) throw new Error('tables de butée introuvables')
  const door = readEvents(rom, header.events).doors[0]
  return {
    width: map.width,
    lava: map.tiles.flatMap((t, i) => (t && t.kind === MAGMA && !t.blocked ? [i] : [])),
    start: denStarts(readArm9(rom)),
    models: [0, 1, 0],
    ...stops,
    exits: [[door.x - map.originX, door.z - map.originZ - 1], ...coords.map((c): [number, number] => [c.x, c.y])],
    pieces: ids.map((id) => turnedPieces(rom, block, id))
  }
}

// Vignettes animées : gardées sur le disque à côté de chaque bloc, puis réunies en une planche par carte
// (les vignettes identiques ne sont rangées qu'une fois).
import { deflateSync, inflateSync } from 'zlib'
import { ANIM_CELL, ANIM_COLUMNS, type AnimSteps } from '../../../shared/sinnohAnim'
import { encodePngRgba } from '../../png'
import { CELL_BYTES, type AnimCell } from './gen4AnimCells'
import type { DoorShot } from './gen4Doors'

// les vignettes aux images identiques n'en gardent qu'une
export function encodeCells(cells: AnimCell[], doors: DoorShot[]): Buffer {
  const seen = new Map<string, number>()
  const strips: Uint8Array[] = []
  const list = cells.map((c) => {
    const key = Buffer.from(c.data.buffer, c.data.byteOffset, c.data.byteLength).toString('latin1')
    let at = seen.get(key)
    if (at === undefined) seen.set(key, (at = strips.push(c.data) - 1))
    return [c.x, c.y, c.top, at]
  })
  const groups: AnimSteps[] = []
  const of = cells.map((c) => {
    let g = groups.indexOf(c.steps)
    if (g < 0) g = groups.push(c.steps) - 1
    return g
  })
  const head = Buffer.from(JSON.stringify({ groups, cells: list.map((c, i) => [...c, of[i]]), strips: strips.map((x) => x.length), doors: doors.map(({ data, ...d }) => ({ ...d, len: data.length })) }))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return deflateSync(Buffer.concat([size, head, ...strips, ...doors.map((d) => d.data)]), { level: 6 })
}

export function decodeCells(blob: Buffer): { cells: AnimCell[]; doors: DoorShot[] } {
  const b = inflateSync(blob)
  let at = 4 + b.readUInt32LE(0)
  const head = JSON.parse(b.subarray(4, at).toString()) as { groups: AnimSteps[]; cells: [number, number, 0 | 1, number, number][]; strips: number[]; doors: (Omit<DoorShot, 'data'> & { len: number })[] }
  const strips = head.strips.map((len) => b.subarray(at, (at += len)))
  const doors = head.doors.map(({ len, ...d }) => ({ ...d, data: b.subarray(at, (at += len)) }))
  return { cells: head.cells.map(([x, y, top, strip, group]) => ({ x, y, top, steps: head.groups[group], data: strips[strip] })), doors }
}

export interface PackedAnim {
  groups: AnimSteps[]
  cells: number[]
  png: Buffer
}

export class AnimPacker {
  private groups: AnimSteps[] = []
  private groupIds = new Map<string, number>()
  private frames: Uint8Array[] = []
  private strips = new Map<string, number>()
  private cells: number[] = []

  /** Vignettes d'un bloc, posé à (dx, dy) pixels du coin de la carte. */
  add(cells: AnimCell[], dx: number, dy: number): void {
    for (const c of cells) {
      const key = c.steps.join(';')
      let group = this.groupIds.get(key)
      if (group === undefined) this.groupIds.set(key, (group = this.groups.push(c.steps) - 1))
      const strip = Buffer.from(c.data.buffer, c.data.byteOffset, c.data.byteLength).toString('latin1')
      let first = this.strips.get(strip)
      if (first === undefined) {
        this.strips.set(strip, (first = this.frames.length))
        for (let o = 0; o < c.data.length; o += CELL_BYTES) this.frames.push(c.data.subarray(o, o + CELL_BYTES))
      }
      this.cells.push(dx + c.x, dy + c.y, c.top, group, first)
    }
  }

  pack(): PackedAnim | undefined {
    if (!this.frames.length) return undefined
    const width = ANIM_COLUMNS * ANIM_CELL
    const height = Math.ceil(this.frames.length / ANIM_COLUMNS) * ANIM_CELL
    const rgba = Buffer.alloc(width * height * 4)
    this.frames.forEach((f, i) => {
      const x = (i % ANIM_COLUMNS) * ANIM_CELL
      const y = Math.floor(i / ANIM_COLUMNS) * ANIM_CELL
      for (let row = 0; row < ANIM_CELL; row++) rgba.set(f.subarray(row * ANIM_CELL * 4, (row + 1) * ANIM_CELL * 4), ((y + row) * width + x) * 4)
    })
    return { groups: this.groups, cells: this.cells, png: encodePngRgba(width, height, rgba) }
  }
}

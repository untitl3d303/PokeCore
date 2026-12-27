// Code du jeu vu comme la mémoire de la console : le programme principal et les modules chargés ensemble.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'

export interface CodeModule {
  id: number // -1 : programme principal
  base: number
  data: Buffer
}

const cache = new WeakMap<NdsRom, { main: CodeModule; overlays: CodeModule[] }>()

export function readGen5Modules(rom: NdsRom): { main: CodeModule; overlays: CodeModule[] } {
  let got = cache.get(rom)
  if (got) return got
  got = {
    main: { id: -1, base: rom.read(0x28, 4).readUInt32LE(0), data: readArm9(rom) },
    overlays: Array.from({ length: overlayCount(rom) }, (_, id) => ({ id, base: overlayAddress(rom, id), data: readOverlay(rom, id) }))
  }
  cache.set(rom, got)
  return got
}

export const holds = (m: CodeModule, address: number): boolean => address >= m.base && address < m.base + m.data.length
export const overlaps = (a: CodeModule, b: CodeModule): boolean => a.base < b.base + b.data.length && b.base < a.base + a.data.length

/** Mémoire de code : `null` hors des modules chargés. */
export class CodeMemory {
  constructor(readonly modules: CodeModule[]) {}
  private at(address: number, size: number): [Buffer, number] | null {
    for (const m of this.modules) if (holds(m, address) && address + size <= m.base + m.data.length) return [m.data, address - m.base]
    return null
  }
  has(address: number): boolean {
    return this.at(address, 2) !== null
  }
  u16(address: number): number | null {
    const p = this.at(address, 2)
    return p ? p[0].readUInt16LE(p[1]) : null
  }
  u32(address: number): number | null {
    const p = this.at(address, 4)
    return p ? p[0].readUInt32LE(p[1]) : null
  }
}

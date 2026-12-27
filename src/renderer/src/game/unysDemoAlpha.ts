// Transparence des matériaux d'une cinématique (animation de couleurs, bloc MAT0) : la seule couleur que nous suivons.
import { g3dBlocks, g3dDict, u16, u32, u8 } from '@shared/ds3d/g3d'

const ALPHA = 16 // place de la transparence parmi les cinq réglages de couleur d'un matériau
const CONSTANT = 0x20000000

export function alphaOf(b: Uint8Array): { frames: number; at: (f: number) => Map<string, number> } | null {
  const block = g3dBlocks(b).get('MAT0')
  const first = block === undefined ? undefined : g3dDict(b, block + 8)[0]
  if (block === undefined || !first) return null
  const anim = block + u32(b, first.at)
  const frames = u16(b, anim + 4)
  const mats = g3dDict(b, anim + 8).map((m) => ({ name: m.name, info: u32(b, m.at + ALPHA) }))
  return {
    frames,
    at: (f) =>
      new Map(
        mats.map(({ name, info }) => {
          const value = info & 0xffff
          const at = Math.floor(Math.min(f, frames - 1) / (1 << (info >>> 30)))
          return [name, (info & CONSTANT ? value : u8(b, anim + value + at)) & 31]
        })
      )
  }
}

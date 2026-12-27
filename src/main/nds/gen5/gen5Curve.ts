// Courbes toutes faites d'un personnage (archive a/2/0/0) : u32 nombre d'images, trois indicateurs, puis par image
// neuf flottants (échelle, rotation en degrés, déplacement en unités du monde).
import { unpacked, type NdsRom } from '../ndsRom'

const ARCHIVE = 'a/2/0/0'
const HEAD = 8
const FRAME = 36

/** Par image : [dx, dy, dz, sens], à plat à la suite ; vide si le fichier n'a pas cette forme. */
export function readGen5Curve(rom: NdsRom, file: number): number[] {
  const raw = rom.narc(ARCHIVE)[file]
  if (!raw) return []
  const b = unpacked(raw)
  const count = b.length >= HEAD ? b.readUInt32LE(0) : 0
  if (!count || b.length !== HEAD + count * FRAME) return []
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const at = HEAD + i * FRAME
    const turn = ((Math.round(b.readFloatLE(at + 16) / 90) % 4) + 4) % 4
    out.push(Math.round(b.readFloatLE(at + 24)), Math.round(b.readFloatLE(at + 28)), Math.round(b.readFloatLE(at + 32)), [0, 3, 1, 2][turn])
  }
  return out
}

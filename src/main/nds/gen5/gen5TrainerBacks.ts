// Classes de dresseur qui ont une vue de dos à elles (a/0/7/2) : table de paires (classe, image) dans le code.
// Forme : elle commence par le héros (classe 0, image 0) puis l'héroïne (1, 1), classes toutes différentes,
// et ses images couvrent toutes celles de l'archive. Les autres classes prennent le dos d'un des deux héros.
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { GEN5_PIC_FILES, readGen5Trainers } from './gen5Trainers'
import { GEN5_TRAINER_BACKS } from './gen5TrainerPics'

export function findGen5BackTables(b: Buffer, classes: number, backs: number): Map<number, number>[] {
  const found: Map<number, number>[] = []
  for (let o = 0; o + backs * 4 <= b.length; o += 4) {
    if (b.readUInt32LE(o) !== 0 || b.readUInt32LE(o + 4) !== 0x10001) continue
    const table = new Map<number, number>()
    for (let at = o; at + 4 <= b.length; at += 4) {
      const [cls, pic] = [b.readUInt16LE(at), b.readUInt16LE(at + 2)]
      if (cls >= classes || pic >= backs || table.has(cls)) break
      table.set(cls, pic)
    }
    if (new Set(table.values()).size === backs) found.push(table)
  }
  return found
}

const cache = new WeakMap<NdsRom, Map<number, number> | null>()
function backTable(rom: NdsRom): Map<number, number> | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  const classes = readGen5Trainers(rom).classes.length
  const backs = rom.narc(GEN5_TRAINER_BACKS).length / GEN5_PIC_FILES
  const hits = findGen5BackTables(readArm9(rom), classes, backs)
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...findGen5BackTables(readOverlay(rom, i), classes, backs))
  got = hits.length === 1 ? hits[0] : null
  cache.set(rom, got)
  return got
}

/** Image de dos d'une classe ; sans la sienne, celle du héros (classe féminine) ou de l'héroïne, comme le jeu. */
export function gen5BackPic(rom: NdsRom, cls: number): number {
  return backTable(rom)?.get(cls) ?? (readGen5Trainers(rom).female?.[cls] ? 0 : 1)
}

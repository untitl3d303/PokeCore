// Concours d'insectes : tables lues dans la ROM HeartGold (rencontres, insectes des participants, leurs classes).
import type { BugEncounter, BugEntry } from '@shared/johtoBug'
import { readArm9 } from './nds/ndsIcons'
import { overlayCount, readOverlay } from './nds/ndsOverlay'
import type { NdsRom } from './nds/ndsRom'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import { readBugContest } from './nds/hgss/hgssContests'

/** Liste du jour : la première avant le {#Dex} national, sinon mardi 1, jeudi 2, samedi 3. */
export const bugTable = (rom: NdsRom, weekday: number, national: boolean): BugEncounter[] => readBugContest(rom)[national ? Math.floor(weekday / 2) : 0]

/** Dix participants, huit insectes possibles chacun (8 octets par fiche). */
export function bugEntries(rom: NdsRom): BugEntry[][] {
  const b = rom.file('data/mushi/mushi_trainer.bin')
  if (b.length !== 640) throw new Error(`participants du concours illisibles : ${b.length} octets`)
  return Array.from({ length: 10 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => {
      const o = (i * 8 + j) * 8
      return { national: b[o], day: b[o + 1], species: b.readUInt16LE(o + 2), score: b.readUInt16LE(o + 4), spread: b.readUInt16LE(o + 6) }
    })
  )
}

const classes = new WeakMap<NdsRom, number[]>()

/** Classe de chaque participant : dix nombres dans un module de code, les 1er, 2e, 5e et 8e identiques, les six autres tous différents. */
export function bugClasses(rom: NdsRom): number[] {
  let out = classes.get(rom)
  if (out) return out
  const count = trainerClassNames(rom).length
  const found: number[][] = []
  const look = (b: Buffer): void => {
    for (let o = 0; o + 20 <= b.length; o += 2) {
      const same = b.readUInt16LE(o)
      if (same === 0 || same >= count || b.readUInt16LE(o + 2) !== same || b.readUInt16LE(o + 8) !== same || b.readUInt16LE(o + 14) !== same) continue
      const list = Array.from({ length: 10 }, (_, i) => b.readUInt16LE(o + i * 2))
      const rest = [2, 3, 5, 6, 8, 9].map((i) => list[i])
      if (rest.every((c) => c > 0 && c < count && c !== same) && new Set(rest).size === 6) found.push(list)
    }
  }
  look(readArm9(rom))
  for (let i = 0; i < overlayCount(rom); i++) look(readOverlay(rom, i))
  if (found.length !== 1) throw new Error(`classes du concours : ${found.length} tables trouvées`)
  classes.set(rom, (out = found[0]))
  return out
}

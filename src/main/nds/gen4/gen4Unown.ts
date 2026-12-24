// Platine, Ruines des {#Mon} à 28 formes : la salle décide des lettres. La fiche de rencontres porte un numéro de
// groupe ; la table des groupes est dans un module de code, retrouvée par sa forme : huit paires (nombre,
// adresse d'une liste de lettres) qui se partagent les 28 lettres sans en répéter une.
import { UNOWN_LETTERS, UNOWN_NUM } from '@shared/unown'
import type { WildArea, WildTables } from '@shared/wild'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'

const GROUPS = 8
const GROUP_AT = 160 // numéro de groupe dans la fiche de rencontres : 1 à 8, 0 = le premier

/** Les huit listes de lettres d'un module chargé à l'adresse `base` ; null s'il ne les a pas. */
export function findUnownGroups(code: Buffer, base: number): number[][] | null {
  table: for (let o = 0; o + GROUPS * 8 <= code.length; o += 4) {
    const groups: number[][] = []
    const seen = new Set<number>()
    for (let i = 0; i < GROUPS; i++) {
      const n = code.readUInt32LE(o + i * 8)
      const at = code.readUInt32LE(o + i * 8 + 4) - base
      if (n < 1 || n > UNOWN_LETTERS || at < 0 || at + n > code.length) continue table
      const letters = [...code.subarray(at, at + n)]
      for (const l of letters) {
        if (l >= UNOWN_LETTERS || seen.has(l)) continue table
        seen.add(l)
      }
      groups.push(letters)
    }
    if (seen.size === UNOWN_LETTERS) return groups
  }
  return null
}

const cache = new WeakMap<NdsRom, number[][] | null>()

export function unownGroups(rom: NdsRom): number[][] | null {
  let groups = cache.get(rom)
  if (groups !== undefined) return groups
  groups = null
  try {
    for (let id = 0; id < overlayCount(rom) && !groups; id++) groups = findUnownGroups(readOverlay(rom, id), overlayAddress(rom, id))
  } catch (e) {
    console.error('Platine, lettres des Ruines illisibles :', e)
  }
  cache.set(rom, groups)
  return groups
}

/** Pose les lettres de la salle sur les tables qui ont l'espèce ; table introuvable : rien (lettre au hasard). */
export function addUnownPool(rom: NdsRom, file: Buffer, tables: WildTables): WildTables {
  const areas = (Object.values(tables) as WildArea[]).filter((a) => a.slots.some((s) => s.species === UNOWN_NUM))
  if (!areas.length) return tables
  const pool = unownGroups(rom)?.[Math.max(0, file.readUInt32LE(GROUP_AT) - 1)]
  if (pool) for (const a of areas) a.letterPool = pool
  return tables
}

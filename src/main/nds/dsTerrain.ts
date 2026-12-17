// Décor 3D des combats en mode « Blanc 2 uniquement » : modèles lus dans la ROM DS à la demande, gardés en mémoire.
import { dsTerrainOf, parseBgTables, sceneFiles, seasonOf, type BgTables, type DsBattleScene } from '../../shared/ds3d/battleScene'
import { parseBmd, type DsModel } from '../../shared/ds3d/mdl0'
import type { NdsRom } from './ndsRom'
import { unpacked } from './ndsRom'

const TABLES = 'a/1/5/1'
const MODELS = 'a/0/1/1'

const tables = new WeakMap<NdsRom, BgTables>()
const models = new WeakMap<NdsRom, Map<number, DsModel | null>>()

export function bgTables(rom: NdsRom): BgTables {
  let t = tables.get(rom)
  if (!t) {
    const [types, fields, stages] = rom.narc(TABLES).map(unpacked)
    tables.set(rom, (t = parseBgTables(types, fields, stages)))
  }
  return t
}

export function dsModel(rom: NdsRom, n: number | null): DsModel | null {
  if (n === null) return null
  let m = models.get(rom)
  if (!m) models.set(rom, (m = new Map()))
  if (!m.has(n)) {
    const b = rom.narc(MODELS)[n]
    m.set(n, b ? parseBmd(unpacked(b)) : null)
  }
  return m.get(n) ?? null
}

/** Décor d'un terrain de combat (numéros de Rouge Feu), à la saison du mois. */
export function dsBattleScene(rom: NdsRom, terrain: number, month = new Date().getMonth()): DsBattleScene {
  const [bg, t] = dsTerrainOf(terrain)
  const f = sceneFiles(bgTables(rom), bg, t, seasonOf(month))
  return { field: dsModel(rom, f.field), stages: [dsModel(rom, f.stages[0]), dsModel(rom, f.stages[1])] }
}

// Données du Dôme de Combat côté processus principal : lecture de la ROM (battle-dome.json, extrait à la demande), et les espèces /
// attaques vues par les règles du tournoi (domeBracket).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { DomeDex } from '@shared/domeBracket'
import type { DomeMon } from '@shared/frontierDome'
import type { StoredMon } from '@shared/mon'
import { spreadEvs, type RentalMon, type TentMon } from '@shared/battleTent'
import { GEN3_NATURES } from './daycare'
import { gameDex } from './gameData'
import { speciesId } from './trainerBattle'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { createReader } from './gbaMaps'
import { extractDome, type DomeData } from './gbaDome'

let cache: { sha1: string; data: DomeData } | null = null
export async function loadDome(): Promise<DomeData | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 === rom.sha1) return cache.data
  const file = join(cacheDirFor(rom.sha1), 'battle-dome.json')
  try {
    cache = { sha1: rom.sha1, data: JSON.parse(await readFile(file, 'utf-8')) as DomeData }
    return cache.data
  } catch {
    // pas encore extrait
  }
  try {
    const path = await activeRomPath()
    const data = path ? extractDome(createReader(await readFile(path))) : null
    if (!data) return null
    await writeFile(file, JSON.stringify(data)).catch(() => undefined)
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}

let moveIds: Map<number, string> | null = null
const moveOf = (n: number): string | undefined => (moveIds ??= new Map(gameDex.moves.all().map((m) => [m.num, m.id]))).get(n)
const TYPE_FACTOR = [10, 20, 5, 0]

export const domeDex: DomeDex = {
  species: (n) => {
    const sp = gameDex.species.get(speciesId(n) ?? '')
    return { types: [...(sp.types ?? [])], ability: (sp.abilities?.[0] ?? '').toLowerCase().replace(/[^a-z]/g, ''), baseSum: Object.values(sp.baseStats ?? {}).reduce((a, b) => a + b, 0) }
  },
  move: (n) => {
    const m = gameDex.moves.get(moveOf(n) ?? '')
    return { type: m.type, power: !m.exists || m.category === 'Status' ? 0 : m.basePower || 1, explosion: m.id === 'explosion' || m.id === 'selfdestruct' }
  },
  factor: (atk, def) => TYPE_FACTOR[gameDex.types.get(def).damageTaken[atk] ?? 0] ?? 10
}

export const fromRental = (mons: TentMon[], r: RentalMon): DomeMon => {
  const m = mons[r.id]
  return { rental: { id: r.id, ability: r.ability, female: r.female }, species: m.species, moves: [...m.moves], nature: m.nature, evs: spreadEvs(m.evSpread) }
}
export const fromStored = (m: StoredMon): DomeMon => ({
  species: gameDex.species.get(m.species).num,
  moves: m.moves.map((x) => gameDex.moves.get(x).num),
  nature: Math.max(0, (GEN3_NATURES as readonly string[]).indexOf(m.nature)),
  evs: [m.evs.hp, m.evs.atk, m.evs.def, m.evs.spe, m.evs.spa, m.evs.spd]
})
export const moveNumber = (id: string | undefined): number => (id ? Math.max(0, gameDex.moves.get(id).num || 0) : 0)

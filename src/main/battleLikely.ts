// Les adversaires qu'on peut rencontrer sur une carte, les plus probables d'abord : la 3D les prépare au calme.
// Lecture seule : rien n'est tiré au sort, rien n'est écrit, et rien n'est montré au joueur.
import { ipcMain } from 'electron'
import { Dex } from '@pkmn/dex'
import type { SoonMon } from '@shared/api'
import { countBadges } from '@shared/coop/levelCap'
import { IPC7V } from '@shared/battle7View'
import { LAND_WEIGHTS, WATER_WEIGHTS, type WildTables } from '@shared/wild'
import { randomWild, speciesIdOf } from './randomizer'
import { activeRom, getActiveRegion } from './romStore'
import { currentDifficulty } from './runStore'
import { loadSave } from './saveStore'
import { isSinnoh, isUnys } from './sinnohPlay'
import { loadTrainer } from './trainerBattle'
import { loadWild, sinnohTables } from './wildStore'

/** combattants gardés en tête : au-delà, les modèles lus seraient oubliés avant de servir */
const MOST = 9

const soonOf = (species: string, gender?: string): SoonMon => {
  const num = Dex.species.get(species).num
  return { dexNum: num, shiny: false, gender: gender === 'F' ? 'F' : 'M' }
}

async function wildOf(group: number, index: number): Promise<SoonMon[]> {
  const zone = `${group}-${index}`
  const tables: WildTables | undefined = isSinnoh() ? await sinnohTables(group, index) : (await loadWild(getActiveRegion()))?.[zone]
  const out: SoonMon[][] = []
  for (const kind of ['land', 'water'] as const) {
    const area = tables?.[kind]
    if (!area) continue
    const weights = area.weights ?? (kind === 'water' ? WATER_WEIGHTS : LAND_WEIGHTS)
    const chances = new Map<string, number>()
    const all = area.slots.map((s) => s.species)
    weights.forEach((weight, i) => {
      const slot = area.slots[i]
      if (!slot || slot.species < 1) return
      const id = speciesIdOf(randomWild(`${zone}:${kind}`, i, slot.species, all))
      if (id) chances.set(id, (chances.get(id) ?? 0) + weight)
    })
    out.push([...chances].sort((a, b) => b[1] - a[1]).map(([id]) => soonOf(id)))
  }
  return out.flat()
}

async function trainersOf(ids: number[]): Promise<SoonMon[]> {
  const save = await loadSave()
  const rom = await activeRom()
  const diff = currentDifficulty()
  const badges = countBadges((f) => save.story.flags.includes(f), save.region)
  const out: SoonMon[] = []
  for (const id of ids) {
    if (out.length >= MOST) break
    if (!Number.isInteger(id) || id < 0 || save.story.flags.includes(0x500 + id)) continue
    const setup = await loadTrainer(rom?.sha1 ?? '', id, save.intro?.rivalName ?? 'Blue', () => undefined, diff, { badges, peek: true }).catch(() => null)
    out.push(...(setup?.foes ?? []).slice(0, setup?.double ? 2 : 1).map((m) => soonOf(m.species, m.gender)))
  }
  return out
}

export function registerBattleLikelyIpc(): void {
  ipcMain.handle(IPC7V.likely, async (_e, group: number, index: number, trainers: number[]): Promise<SoonMon[]> => {
    if (isUnys()) return []
    try {
      const [wild, foes] = [await wildOf(group, index), await trainersOf(Array.isArray(trainers) ? trainers : [])]
      // un sauvage, un dresseur, et ainsi de suite
      const mixed = Array.from({ length: Math.max(wild.length, foes.length) }, (_, i) => [wild[i], foes[i]]).flat()
      const seen = new Set<number>()
      return mixed.filter((m): m is SoonMon => !!m && !seen.has(m.dexNum!) && !!seen.add(m.dexNum!)).slice(0, MOST)
    } catch (e) {
      console.warn('adversaires probables illisibles', e)
      return []
    }
  })
}

// Questions des scripts de Sinnoh sur l'équipe, le Dex et les essaims (service « sinnohx »).
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { ASK } from '@shared/sinnohRun/extras'
import { monSize, sizeHash, type SizeStep } from '@shared/sizeRecord'
import { HONEY_STATUS, honeyStatus, slather } from '@shared/honey'
import { findSizeTable } from './sizeRecordRom'
import type { Reader } from './gbaMaps'
import { overlayCount, readOverlay } from './nds/ndsOverlay'
import { readGen4DexTexts } from './nds/gen4/gen4Dex'
import { honeySpecies, honeyTrees } from './nds/gen4/gen4Honey'
import { swarmToday } from './sinnohSwarm'
import { hiddenPower } from '@shared/team'
import { GEN3_NATURES } from './daycare'
import { platinumRom } from './sinnohData'
import { isHgss } from './nds/hgss/hgssRom'
import { writeSave } from './saveStore'

// rang des types sur DS (le 9 est « ??? »)
const TYPES = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', '???', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark']
const NO_SLOT = 0xff
const COMBEE = 415
// hors du compte national : monstres qu'on ne peut pas obtenir en jouant
const NOT_COUNTED = new Set([151, 249, 250, 251, 385, 386, 489, 490, 491, 492, 493])

const num = (m: StoredMon): number => Dex.species.get(m.species).num
const hatched = (m: StoredMon | undefined): m is StoredMon => !!m && m.egg === undefined
const personality = (uid: string): number => [...uid].reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0xffff, 0)

// Numéros du Dex de Sinnoh (0 : hors de la région), lus dans la ROM.
const REGIONAL = 'poketool/pl_pokezukan.narc'
const LOCAL_GOAL = 210

async function localSeen(seen: number[]): Promise<number[]> {
  const rom = await platinumRom()
  if (!rom || isHgss(rom)) return []
  const dex = rom.narc(REGIONAL)[0]
  return [...new Set(seen)].filter((n) => n > 0 && n * 2 + 1 < dex.length && dex.readUInt16LE(n * 2) > 0)
}

// Taille en millimètres : hauteur de l'espèce et table des paliers, toutes deux lues dans la ROM.
let sizes: { table: SizeStep[]; heights: number[] } | null = null
async function sizeMm(species: number, factor: number): Promise<number> {
  const rom = await platinumRom()
  if (!rom || isHgss(rom)) return 0
  if (!sizes) {
    for (let i = 0; i < overlayCount(rom) && !sizes; i++) {
      const b = readOverlay(rom, i)
      const table = findSizeTable({ rom: b, u8: (o: number) => b[o], u16: (o: number) => b.readUInt16LE(o) } as unknown as Reader)
      if (table) sizes = { table, heights: readGen4DexTexts(rom).heights }
    }
  }
  return sizes ? monSize(sizes.table, sizes.heights[species] ?? 0, factor) : 0
}

const honeyRank = async (zone: number): Promise<number> => {
  const rom = await platinumRom()
  return rom ? honeyTrees(rom).findIndex((t) => t.zone === zone) : -1
}

export async function sinnohExtrasService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (op !== 'sinnohx') return null
  const [code, x = 0, y = 0] = a
  const mon = save.party[x]
  switch (code) {
    case ASK.natureSlot: {
      const at = save.party.findIndex((m) => hatched(m) && m.nature.toLowerCase() === GEN3_NATURES[x])
      return at < 0 ? NO_SLOT : at
    }
    case ASK.nature: return hatched(mon) ? Math.max(0, GEN3_NATURES.indexOf(mon.nature.toLowerCase())) : 0
    case ASK.level: return hatched(mon) ? mon.level : 0
    case ASK.evTotal: return mon ? Object.values(mon.evs).reduce((s, n) => s + n, 0) : 0
    case ASK.hiddenPower: return hatched(mon) ? Math.max(0, TYPES.indexOf(hiddenPower(mon.ivs).type)) : 0xffff
    case ASK.outsider: return mon && mon.originTrainer !== save.trainerName ? 1 : 0
    case ASK.combee: {
      const genders = new Set(save.party.filter((m) => hatched(m) && num(m) === COMBEE).map((m) => m.gender))
      return genders.has('M') && genders.has('F') ? 2 : genders.has('F') ? 1 : 0
    }
    case ASK.repeated: return save.party.filter((m) => hatched(m) && num(m) === x).length
    case ASK.fateful: return NO_SLOT // aucune rencontre d'évènement n'est marquée
    case ASK.seen: return new Set(save.dex.seen).size
    case ASK.caught: return new Set(save.dex.caught).size
    case ASK.localDone: return (await localSeen(save.dex.seen)).length >= LOCAL_GOAL ? 1 : 0
    case ASK.nationalDone: return new Set(save.dex.caught.filter((n) => n <= 493 && !NOT_COUNTED.has(n))).size >= 493 - NOT_COUNTED.size ? 1 : 0
    case ASK.hasSeen: return save.dex.seen.includes(x) ? 1 : 0
    case ASK.randomSeen: {
      const seen = await localSeen(save.dex.seen)
      return seen.length ? seen[Math.floor(Math.random() * seen.length)] : 25
    }
    case ASK.type1: case ASK.type2: {
      if (!hatched(mon)) return 0
      const types = Dex.species.get(mon.species).types
      return Math.max(0, TYPES.indexOf((types[code === ASK.type2 ? 1 : 0] ?? types[0]).toLowerCase()))
    }
    case ASK.markSeen:
      if (x > 0 && !save.dex.seen.includes(x)) {
        save.dex.seen.push(x)
        await writeSave(save)
      }
      return 1
    case ASK.species: return hatched(mon) ? num(mon) : 0
    case ASK.sizeFactor: return mon ? sizeHash(personality(mon.uid), mon.ivs) : 0
    case ASK.sizeMm: return sizeMm(x, y)
    case ASK.swarm: {
      const rom = await platinumRom()
      const found = rom ? swarmToday(rom) : null
      return found ? found.place * 1000 + found.species : 0
    }
    case ASK.honeyStatus: return honeyStatus(save.honey, x, Date.now())
    case ASK.honeyPut: {
      slather((save.honey ??= { trees: {} }), x, await honeyRank(x), save.trainerName, Date.now())
      await writeSave(save)
      return 1
    }
    case ASK.honeyTake: {
      const rom = await platinumRom()
      const tree = save.honey?.trees[x]
      if (!rom || !tree || honeyStatus(save.honey, x, Date.now()) !== HONEY_STATUS.ready) return 0
      delete save.honey!.trees[x]
      await writeSave(save)
      return honeySpecies(rom, tree.group, tree.slot) * 1000 + 5 + Math.floor(Math.random() * 11)
    }
  }
  return 0
}

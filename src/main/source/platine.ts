// « La partie en cours lit Platine ? » : à Sinnoh, avec la ROM Platine, noms, textes et chiffres viennent d'elle, même si
// une ROM GBA est là. Chaque fonction rend null ailleurs (ou si la lecture échoue) : l'appelant garde sa lecture GBA.
// Les lectures sont gardées par ROM ouverte, à part des mémoires GBA : changer de partie ne mélange rien.
import './sinnohLearn'
import type { BattleTexts } from '@shared/battleTexts'
import type { GrowthData } from '@shared/growth'
import type { GameNames } from '@shared/names'
import type { NurseTexts } from '@shared/nurse'
import type { DaycareTexts } from '@shared/daycare'
import type { FishTexts } from '@shared/fishing'
import { setRomWords } from '@shared/lang/words'
import type { DexEntry } from '../gbaDex'
import { isJohto, isSinnoh } from '../sinnohPlay'
import { platinumRom } from '../sinnohData'
import { anyKey, anyNames, anySpecies } from '../nds/dsFallback'
import { extend, withDsAbilities, withDsDex, withDsGrowth } from '../nds/dsMerge'
import type { NdsRom } from '../nds/ndsRom'
import { gen4BattleTexts } from '../nds/gen4/gen4BattleText'
import { gen4FieldTexts } from '../nds/gen4/gen4DataField'
import { gen4DexEntries, gen4GameNames, gen4Growth, gen4RegionalDex, gen4Tms } from '../nds/gen4/gen4GameData'
import { gen4EvoPlaces, gen4Evolutions } from '../nds/gen4/gen4LevelMoves'
import { setSinnohEvoData } from './evoData'

// Au-delà de Platine (Random avec la génération 5) : complété par la ROM Blanc 2.
const BEYOND = { species: 494, moves: 468, abilities: 124 }

export async function fromPlatine<T>(read: (rom: NdsRom) => T): Promise<T | null> {
  if (!isSinnoh()) return null
  try {
    const rom = await platinumRom()
    return rom ? read(rom) : null
  } catch (e) {
    console.error('ROM Platine, données :', e)
    return null
  }
}

/** Tables d'évolution de la ROM, à lire avant tout calcul d'évolution à Sinnoh (fait avec les noms). */
async function primeEvolutions(): Promise<void> {
  await fromPlatine((rom) => setSinnohEvoData({ table: gen4Evolutions(rom), places: gen4EvoPlaces(rom) }))
}

let names: { rom: GameNames; key: string; full: GameNames } | null = null

export async function platineNames(): Promise<GameNames | null> {
  const base = await fromPlatine(gen4GameNames)
  if (!base) return null
  await primeEvolutions()
  const key = await anyKey()
  if (names?.rom !== base || names.key !== key) {
    const ds = await anyNames()
    const full: GameNames = {
      ...base,
      species: ds ? extend(base.species, ds.species, BEYOND.species) : base.species,
      moves: ds ? extend(base.moves, ds.moves, BEYOND.moves) : base.moves,
      dsAbilities: ds ? extend(base.dsAbilities, ds.abilities, BEYOND.abilities) : base.dsAbilities,
      berryTexts: isJohto() ? undefined : (await fromPlatine(gen4FieldTexts))?.berries // Johto : textes de terrain pas encore lus
    }
    names = { rom: base, key, full }
  }
  setRomWords({ ...names.full.words, ball: names.full.items?.[4] })
  return names.full
}

export async function platineGrowth(): Promise<GrowthData | null> {
  const base = await fromPlatine(gen4Growth)
  return base && withDsGrowth(base, await anySpecies(), BEYOND.species)
}

export async function platineBattleTexts(): Promise<BattleTexts | null> {
  const base = await fromPlatine(gen4BattleTexts)
  return base && withDsAbilities(base, await anyNames(), BEYOND.abilities)
}

export async function platineDex(): Promise<DexEntry[] | null> {
  const base = await fromPlatine(gen4DexEntries)
  return base && withDsDex(base, await anyNames(), await anySpecies(), BEYOND.species)
}

export const platineTms = (): Promise<number[] | null> => fromPlatine(gen4Tms)
export const platineRegionalDex = (): Promise<number[] | null> => fromPlatine(gen4RegionalDex)
export const platineFish = async (): Promise<FishTexts | null> => (await fromPlatine(gen4FieldTexts))?.fish ?? null
export const platineDaycare = async (): Promise<DaycareTexts | null> => (await fromPlatine(gen4FieldTexts))?.daycare ?? null
export const platineNurse = async (): Promise<NurseTexts | null> => (await fromPlatine(gen4FieldTexts))?.nurse ?? null

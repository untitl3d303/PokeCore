// « La partie en cours lit Blanc 2 ? » : à Unys, noms, textes et chiffres viennent de cette ROM (pendant de
// source/platine). Chaque fonction rend null ailleurs, ou si la lecture échoue : l'appelant garde sa lecture habituelle.
import type { BattleTexts } from '@shared/battleTexts'
import type { DaycareTexts } from '@shared/daycare'
import type { FishTexts } from '@shared/fishing'
import type { GrowthData } from '@shared/growth'
import { setRomWords } from '@shared/lang/words'
import type { GameNames } from '@shared/names'
import type { NurseTexts } from '@shared/nurse'
import type { DexEntry } from './gbaDex'
import { gen5DexEntries, gen5GameNames, gen5Growth, gen5RegionalDex, gen5Tms } from './nds/gen5/gen5GameData'
import { gen5BattleTexts, gen5DaycareTexts, gen5FishTexts, gen5NurseTexts } from './nds/gen5/gen5GameTexts'
import type { NdsRom } from './nds/ndsRom'
import { isUnys } from './sinnohPlay'
import { unysRom } from './unysData'
import { registerUnysEffects } from './unysItemData'
import './unysLearn' // branche les apprentissages de la ROM
import { primeUnysEvolutions } from './unysEvo'

export async function fromUnys<T>(read: (rom: NdsRom) => T): Promise<T | null> {
  if (!isUnys()) return null
  try {
    const rom = await unysRom()
    return rom ? read(rom) : null
  } catch (e) {
    console.error('ROM Blanc 2, données :', e)
    return null
  }
}

export async function unysNames(): Promise<GameNames | null> {
  const names = await fromUnys((rom) => {
    registerUnysEffects(rom) // les soins propres à la 5e génération, dès que le Sac peut les montrer
    primeUnysEvolutions(rom)
    return gen5GameNames(rom)
  })
  if (names) setRomWords({ ...names.words, ball: names.items?.[4] })
  return names
}

export const unysGrowth = (): Promise<GrowthData | null> => fromUnys(gen5Growth)
export const unysBattleTexts = (): Promise<BattleTexts | null> => fromUnys(gen5BattleTexts)
export const unysDex = (): Promise<DexEntry[] | null> => fromUnys(gen5DexEntries)
export const unysTms = (): Promise<number[] | null> => fromUnys(gen5Tms)
export const unysRegionalDex = (): Promise<number[] | null> => fromUnys(gen5RegionalDex)
export const unysNurse = (): Promise<NurseTexts | null> => fromUnys(gen5NurseTexts)
export const unysFish = (): Promise<FishTexts | null> => fromUnys(gen5FishTexts)
export const unysDaycare = (): Promise<DaycareTexts | null> => fromUnys(gen5DaycareTexts)

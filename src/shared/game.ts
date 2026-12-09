import { trObj } from './trLazy'
export type Region = 'kanto' | 'hoenn'
export type GameMode = 'classic' | 'nuzlocke' | 'soullink'

export interface RegionInfo {
  id: Region
  name: string
  game: string
}

export interface ModeInfo {
  id: GameMode
  name: string
  description: string
  coop: boolean
}

export const REGIONS: RegionInfo[] = [
  trObj({ id: 'kanto' as Region, name: 'Kanto' }, { game: ['Rouge Feu / Vert Feuille', 'FireRed / LeafGreen'] }),
  trObj({ id: 'hoenn' as Region, name: 'Hoenn' }, { game: ['Émeraude', 'Emerald'] })
]

export const MODES: ModeInfo[] = [
  trObj({ id: 'classic' as GameMode, coop: false }, { name: ['Classique', 'Classic'], description: ['Aventure normale, sans règle spéciale.', 'Normal adventure, no special rules.'] }),
  trObj({ id: 'nuzlocke' as GameMode, coop: false }, {
    name: ['Nuzlocke', 'Nuzlocke'],
    description: ['1 capture par zone, mort définitive, Dupes Clause, Level Cap.', '1 catch per area, permanent death, Dupes Clause, Level Cap.']
  }),
  trObj({ id: 'soullink' as GameMode, coop: true }, {
    name: ['Soul Link', 'Soul Link'],
    description: ['Nuzlocke à deux : si un {#Mon} lié meurt, celui de ton ami aussi.', "Nuzlocke for two: if a linked {#Mon} dies, your friend's does too."]
  })
]

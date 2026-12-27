import { trObj } from './trLazy'
import { HOENN_PLAYABLE } from './hoennGate'
import { SINNOH_PLAYABLE } from './sinnohGate'
import { JOHTO_PLAYABLE } from './johtoGate'
import { UNYS_PLAYABLE } from './unysGate'
// Sinnoh : seule la carte vient de la ROM DS (Platine) ; tout le reste vient d'une ROM GBA d'appui.
export type Region = 'kanto' | 'hoenn' | 'sinnoh' | 'johto' | 'unys'

/** Régions lues dans une ROM DS : même moteur, mêmes numéros de cartes et de drapeaux (Unys : 5e génération). */
export type DsRegion = 'sinnoh' | 'johto' | 'unys'
export const isDsRegion = (r: unknown): r is DsRegion => r === 'sinnoh' || r === 'johto' || r === 'unys'
/** Région reçue d'ailleurs (réseau, fichier, fenêtre) : connue ? */
export const isRegion = (r: unknown): r is Region => r === 'kanto' || r === 'hoenn' || isDsRegion(r)
// 'soullink' : ancien mode, devenu l'option soulLink du Nuzlocke (gardé pour les vieilles sauvegardes)
export type GameMode = 'classic' | 'nuzlocke' | 'soullink' | 'shinyhunt'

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

const ALL_REGIONS: RegionInfo[] = [
  trObj({ id: 'kanto' as Region, name: 'Kanto' }, { game: ['Rouge Feu / Vert Feuille', 'FireRed / LeafGreen'] }),
  trObj({ id: 'hoenn' as Region, name: 'Hoenn' }, { game: ['Émeraude', 'Emerald'] }),
  trObj({ id: 'sinnoh' as Region, name: 'Sinnoh' }, { game: ['Platine', 'Platinum'] }),
  trObj({ id: 'johto' as Region, name: 'Johto' }, { game: ['HeartGold', 'HeartGold'] }),
  trObj({ id: 'unys' as Region }, { name: ['Unys', 'Unova'], game: ['Blanc 2', 'White 2'] })
]
const opened = (r: RegionInfo): boolean => (HOENN_PLAYABLE || r.id !== 'hoenn') && (SINNOH_PLAYABLE || r.id !== 'sinnoh') && (JOHTO_PLAYABLE || r.id !== 'johto') && (UNYS_PLAYABLE || r.id !== 'unys')

export const REGIONS: RegionInfo[] = ALL_REGIONS.filter(opened)
/** Régions annoncées, pas encore ouvertes : montrées grisées, « Bientôt ». */
export const SOON_REGIONS: RegionInfo[] = ALL_REGIONS.filter((r) => !opened(r))

export const MODES: ModeInfo[] = [
  trObj({ id: 'classic' as GameMode, coop: false }, { name: ['Classique', 'Classic'], description: ['Aventure normale, sans règle spéciale.', 'Normal adventure, no special rules.'] }),
  trObj({ id: 'nuzlocke' as GameMode, coop: false }, {
    name: ['Nuzlocke', 'Nuzlocke'],
    description: ['1 capture par zone, mort définitive, Dupes Clause, Level Cap ; Soul Link en coop.', '1 catch per area, permanent death, Dupes Clause, Level Cap; Soul Link in co-op.']
  }),
  trObj({ id: 'shinyhunt' as GameMode, coop: false }, {
    name: ['Shiny Hunt', 'Shiny Hunt'],
    description: ['Remplir le {#Dex} de Shiny : ensemble (coop) ou en compétition (rival), chaîne de captures en option.', 'Fill the {#Dex} with Shiny: together (co-op) or competing (rival), optional catch combo.']
  })
]

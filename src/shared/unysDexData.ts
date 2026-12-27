/** Ce que la page du {#Dex} de Blanc 2 lit en plus de la liste commune. */
export interface UnysDexEntry {
  types: string[] // noms anglais
  forms: number
  footprint: string // image PNG
  area: string // carte de la région, les lieux où il vit marqués
  places: string[]
}

export type UnysDexOrderKey = 'national' | 'regional' | 'alphabetical' | 'tallest' | 'shortest' | 'heaviest' | 'lightest'

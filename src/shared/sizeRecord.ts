// Records de taille (Grainipiot / Nénupiot, maison d'Atalanopolis) : taille d'un monstre déduite de sa personnalité et de ses
// valeurs individuelles par un « hash » 16 bits, puis d'une table de la ROM (paliers : base, pas, début). Le record est gardé
// dans une variable de script (valeur de départ : 0x8000, jamais battu).
export const DEFAULT_SIZE_RECORD = 0x8000
export const SIZE_HOLDER_KEY = 1000 // cle (dans les textes standards du script) du nom du detenteur par defaut, lu dans la ROM (main/gbaStdStrings)
export const SEEDOT = 273 // numéros nationaux
export const LOTAD = 270
export const SIZE_VAR = { [SEEDOT]: 0x4047, [LOTAD]: 0x404f } as const
export const EM_SEEDOT_INFO = 0x1000 + 122 // GetSeedotSizeRecordInfo / CompareSeedotSize / GetLotadSizeRecordInfo / CompareLotadSize (machine à scripts)
export const EM_SEEDOT_COMPARE = 0x1000 + 123
export const EM_LOTAD_INFO = 0x1000 + 124
export const EM_LOTAD_COMPARE = 0x1000 + 125
export const SIZE_SPECIALS = [EM_SEEDOT_INFO, EM_SEEDOT_COMPARE, EM_LOTAD_INFO, EM_LOTAD_COMPARE]
// Résultats de la comparaison (VAR_RESULT)
export const COMPARE = { none: 0, wrongSpecies: 1, smaller: 2, larger: 3 } as const

export interface SizeStep {
  base: number
  step: number
  start: number // signé 16 bits
}

// Hash d'un monstre : octet haut = ((atk ^ def) * pv) ^ bas de la personnalité ; octet bas = ((spa ^ spd) * vit) ^ haut de la personnalité.
export function sizeHash(personality: number, iv: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number }): number {
  const hi = (((iv.atk & 15) ^ (iv.def & 15)) * (iv.hp & 15)) ^ (personality & 0xff)
  const lo = (((iv.spa & 15) ^ (iv.spd & 15)) * (iv.spe & 15)) ^ ((personality >> 8) & 0xff)
  return ((hi << 8) + lo) & 0xffff
}

// Taille en dixièmes de centimètre : hauteur (décimètres) × palier / 10, palier = base + (hash - début) / pas.
export function monSize(table: SizeStep[], heightDm: number, hash: number): number {
  // palier : le premier dont le début dépasse le hash, moins un ; au-delà du 15e début, le dernier (indice 15)
  let i = 15
  for (let k = 1; k < 15; k++) {
    if (hash < (table[k].start & 0xffff)) {
      i = k - 1
      break
    }
  }
  const t = table[i]
  const mult = t.base + Math.floor((hash - (t.start & 0xffff)) / t.step)
  return Math.floor((heightDm * mult) / 10)
}

export function formatSize(size: number, point: string): string {
  return `${Math.floor(size / 10)}${point}${size % 10}`
}

// Numéros des décors de combat (ordre de la table de la ROM, vérifié visuellement).
export const TERRAIN = {
  grass: 0,
  longGrass: 1,
  sand: 2,
  underwater: 3,
  water: 4,
  pond: 5,
  mountain: 6,
  cave: 7,
  building: 8,
  plain: 9
} as const

// Types de carte (octet 0x17 de l'en-tête de carte).
export const MAP_TYPE = { underground: 4, underwater: 5, oceanRoute: 6, indoor: 8, secretBase: 9 } as const

// Comportements de case (Émeraude) qui changent le décor.
export const BEH = { longGrass: 3, deepSand: 6, indoorEncounter: 11, mountainTop: 12, pond: 16, interiorDeepWater: 17, deepWater: 18, oceanWater: 21, sand: 33 } as const

export interface BattleBgMapInfo {
  type: number
  grass: boolean
  sandy?: boolean // Émeraude : tempête de sable (Route 111) ou Route 113 : décor de sable hors herbe et eau
  scene?: number // Émeraude : octet « scène de combat » de la carte (0 = normale)
}

export interface BattleBgMeta {
  count: number
  maps: Record<string, BattleBgMapInfo>
  variants?: BgVariant[] // Émeraude : décors spéciaux disponibles (bg-v-<nom>.png)
  trainerBg?: Record<number, BgVariant> // Émeraude : dresseurs à décor propre (chefs d'arène, Maître)
}

export interface BattleBackground {
  terrain: number
  variant?: BgVariant // décor spécial (arène, Ligue...) : sert à choisir le terrain 3D
  image: string | null
  entry?: string | null // calque d'entrée (hautes herbes qui glissent au début), 256x112
  wide?: string | null // bande 16x112 de fond du décor (hors écran sur console), répétée sur les côtés en écran large
}

// Herbe haute sous le joueur -> herbe ; sinon selon le type de carte ;
// une carte avec de l'herbe haute -> herbe ; sinon plaine. En Surf (hors grotte) -> eau.
export function chooseTerrain(info: BattleBgMapInfo | undefined, onTallGrass: boolean, onWater = false, beh?: number): number {
  if (beh !== undefined) return chooseTerrainEm(info, onTallGrass, onWater, beh)
  if (onTallGrass) return TERRAIN.grass
  if (info?.type === MAP_TYPE.underground) return TERRAIN.cave
  if (onWater) return TERRAIN.water
  if (info?.type === MAP_TYPE.indoor || info?.type === MAP_TYPE.secretBase) return TERRAIN.building
  if (info?.type === MAP_TYPE.underwater) return TERRAIN.underwater
  if (info?.grass) return TERRAIN.grass
  return TERRAIN.plain
}

// Émeraude : décor choisi par la case du joueur puis par le type de carte, dans l'ordre du jeu.
function chooseTerrainEm(info: BattleBgMapInfo | undefined, onTallGrass: boolean, onWater: boolean, beh: number): number {
  if (onTallGrass) return TERRAIN.grass
  if (beh === BEH.longGrass) return TERRAIN.longGrass
  if (beh === BEH.sand || beh === BEH.deepSand) return TERRAIN.sand
  const deep = beh === BEH.deepWater || beh === BEH.oceanWater || beh === BEH.interiorDeepWater
  const type = info?.type
  if (type === MAP_TYPE.underground) {
    if (beh === BEH.indoorEncounter) return TERRAIN.building
    return onWater ? TERRAIN.pond : TERRAIN.cave
  }
  if (type === MAP_TYPE.indoor || type === MAP_TYPE.secretBase) return TERRAIN.building
  if (type === MAP_TYPE.underwater) return TERRAIN.underwater
  if (type === MAP_TYPE.oceanRoute) return onWater ? TERRAIN.water : TERRAIN.plain
  if (onWater) return deep || beh === 0 ? TERRAIN.water : TERRAIN.pond
  if (beh === BEH.mountainTop) return TERRAIN.mountain
  return info?.sandy ? TERRAIN.sand : TERRAIN.plain
}

// Décors spéciaux d Émeraude (extraits par structure dans gbaBattleBgVariants).
export type BgVariant = 'leader' | 'champion' | 'gym' | 'magma' | 'aqua' | 'sidney' | 'phoebe' | 'glacia' | 'drake' | 'frontier' | 'groudon' | 'kyogre' | 'rayquaza'
// Scène de combat de la carte (0..8) -> décor ; 0 = décor normal.
export const BG_VARIANT_SCENES: (BgVariant | null)[] = [null, 'gym', 'magma', 'aqua', 'sidney', 'phoebe', 'glacia', 'drake', 'frontier']

// Numéros nationaux des légendaires à décor et musique propres (faits du jeu, pas des adresses).
export function legendaryKind(dex: number): 'kyogre' | 'groudon' | 'rayquaza' | 'regi' | null {
  if (dex === 382) return 'kyogre'
  if (dex === 383) return 'groudon'
  if (dex === 384) return 'rayquaza'
  if (dex >= 377 && dex <= 379) return 'regi'
  return null
}

// Ordre du jeu : légendaire, chef d arène / Maître, puis scène de la carte. null = décor normal (chooseTerrain).
export function chooseVariant(meta: BattleBgMeta, info: BattleBgMapInfo | undefined, trainerId?: number, dex?: number): BgVariant | null {
  const have = meta.variants
  if (!have) return null
  const ok = (v: BgVariant | null): BgVariant | null => (v && have.includes(v) ? v : null)
  const leg = dex === undefined ? null : legendaryKind(dex)
  if (leg === 'kyogre' || leg === 'groudon' || leg === 'rayquaza') return ok(leg)
  if (trainerId !== undefined && meta.trainerBg?.[trainerId]) return ok(meta.trainerBg[trainerId])
  return ok(BG_VARIANT_SCENES[info?.scene ?? 0] ?? null)
}

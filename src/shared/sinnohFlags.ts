// Drapeaux et variables de Sinnoh renumérotés pour ne jamais tomber sur les numéros du moteur GBA.
// Drapeaux locaux à la carte : 1 à 0x40 ; variables locales : 0x4000 à 0x401F (effacés par clearTempFieldData).

export const SINNOH_FLAG_BASE = 0x10000
export const SINNOH_LOCAL_FLAG_LAST = 0x40
export const SINNOH_LOCAL_FLAG_HIGH = 0x30000 // locaux 0x20-0x40 : hors de la plage 0x00-0x1F du moteur
export const SINNOH_VAR_SHIFT = 0x1000

export function sinnohFlag(n: number): number {
  if (n < 0x20) return n
  if (n <= SINNOH_LOCAL_FLAG_LAST) return SINNOH_LOCAL_FLAG_HIGH + n
  return SINNOH_FLAG_BASE + n
}

/** Numéro de variable de script (0x4000 et plus). En dessous : une valeur, rendue telle quelle. */
export function sinnohVar(n: number): number {
  if (n < 0x4000) return n
  if (n < 0x4010) return n // locales à la carte
  if (n < 0x8000) return n + SINNOH_VAR_SHIFT
  if (n === 0x800c) return 0x800d // résultat
  if (n === 0x800d) return 0x800f // personnage à qui l'on parle
  if (n < 0x800c) return n
  return n + 0x10 // 0x800E et plus : à l'écart des deux ci-dessus
}

export const isSinnohLocalFlag = (f: number): boolean => f >= SINNOH_LOCAL_FLAG_HIGH && f <= SINNOH_LOCAL_FLAG_HIGH + SINNOH_LOCAL_FLAG_LAST
export const SINNOH_HIGH_LOCAL_VARS: readonly [number, number] = [0x4010 + SINNOH_VAR_SHIFT, 0x401f + SINNOH_VAR_SHIFT]

// Dresseurs : numéro du moteur = SINNOH_TRAINER + numéro DS. Le drapeau « battu » (0x500 + numéro) tombe sur 0x40000 + numéro DS.
export const SINNOH_TRAINER = 0x3fb00
export const SINNOH_TRAINER_COUNT = 0x500
export function sinnohTrainerId(engineId: number): number | null {
  const n = engineId - SINNOH_TRAINER
  return Number.isInteger(n) && n >= 0 && n < SINNOH_TRAINER_COUNT ? n : null
}

// Un personnage accompagne le joueur (combats sauvages à deux) : drapeau, et variable où le script met son numéro
// (0x50100 à 0x50102 : montre, Ligue vaincue, essaims ; 0x50200 : Monde Distorsion ; 0x50300 : Johto ; 0x50400 : applis de la montre)
export const SINNOH_PARTNER = 0x50103
export const SINNOH_HIGH_GEAR = 0x50104 // grand braquet du vélo enclenché
export const SINNOH_PARTNER_VAR = 0x503f
// Piste cyclable (drapeaux de la ROM : sur la piste, gardé en selle par la porte) et lieux cachés de la carte (0 à 3)
export const SINNOH_ON_CYCLING_ROAD = SINNOH_FLAG_BASE + 2452
export const SINNOH_FORCE_BIKE_GATE = SINNOH_FLAG_BASE + 2454
export const SINNOH_HIDDEN_LOCATION = 0x50110

// Badges : drapeaux 0x50000 + n (n = 0 à 7, dans l'ordre du jeu)
export const SINNOH_BADGE = 0x50000

// Attaques de terrain : Force et Anti-Brume actives sur la carte courante (drapeaux locaux libres, effacés en la quittant)
export const SINNOH_STRENGTH = SINNOH_LOCAL_FLAG_HIGH + 1
export const SINNOH_DEFOG = SINNOH_LOCAL_FLAG_HIGH + 2
export const SINNOH_GYM_CLOCK = 0x7f00 // variable : heure de l'horloge de Vestigion, gardée dans la partie
export const SINNOH_LIFT = 0x7f08 // variable : salle et étage du dernier arrêt d'une plateforme (shared/dsLift liftMemo)
export const SINNOH_GYM_WATER = 0x7f07 // variable : niveau d'eau de Verchamps + 1 (0 : jamais touché)

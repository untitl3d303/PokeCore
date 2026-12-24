// Noms des séquences de HeartGold (archive son de la ROM du joueur ; le numéro est retrouvé par le nom).
// Les bruitages de l'interface et du combat portent les mêmes noms que sur Platine (GEN4_SE) : seuls les
// jingles et la musique d'évolution changent. johtoSound.test.ts vérifie que chaque nom existe dans la ROM.
import { GEN4_ALIAS, GEN4_BGM, GEN4_FANFARE } from './gen4Songs'

export const JOHTO_BGM = {
  surf: 'SEQ_GS_NAMINORI',
  bike: 'SEQ_GS_BICYCLE',
  cyclingRoad: 'SEQ_PL_BICYCLE',
  evolution: 'SEQ_GS_SHINKA',
  hallOfFame: 'SEQ_GS_E_DENDOUIRI',
  ending: 'SEQ_GS_ENDING',
  eyesDefault: 'SEQ_GS_EYE_J_SHOUNEN'
} as const

export const JOHTO_WIN = {
  wild: 'SEQ_GS_WIN2', // aussi après une capture
  trainer: 'SEQ_GS_WIN1',
  leader: 'SEQ_GS_WIN3' // Champions, Conseil 4, Maître
} as const

/** Combats sauvages et de dresseur ordinaires : version propre à Kanto. */
export const JOHTO_KANTO_BATTLE: Readonly<Record<string, string>> = {
  SEQ_GS_VS_NORAPOKE: 'SEQ_GS_VS_NORAPOKE_KANTO',
  SEQ_GS_VS_TRAINER: 'SEQ_GS_VS_TRAINER_KANTO'
}

/** Musique du voyage en train (SEQ_GS_E_LINEAR), pendant le plan de la campagne. */
export const JOHTO_TRAIN_BGM = 1095

/** Lueur des yeux de Lugia (SEQ_SE_GS_RUGIA_MENOHIKARI). */
export const JOHTO_EYES_SE = 2317

/** Arènes à mécanisme : trajet du chariot d'Écorcia, plateau de Mauville qui bouge, butée ou levier. */
export const JOHTO_MECA_SE = {
  cart: 2171, // SEQ_SE_GS_ITOMARU_ROBO
  lift: 1552, // SEQ_SE_DP_ELEBETA
  clunk: 1561, // SEQ_SE_DP_KI_GASYAN
  gate: 1571 // SEQ_SE_DP_UG_020 (barrière électrique)
} as const

/** Bruit continu de la pluie (SEQ_SE_DP_T_AME), lancé peu après le début de la pluie. */
export const JOHTO_RAIN_SE = 1592

export const JOHTO_FANFARE = {
  heal: 'SEQ_ME_ASA',
  levelUp: 'SEQ_ME_LVUP',
  evolved: 'SEQ_ME_SHINKAOME',
  item: 'SEQ_ME_ITEM',
  badge: 'SEQ_ME_BADGE'
} as const

const RENAMED: Readonly<Record<string, string>> = {
  [GEN4_FANFARE.heal]: JOHTO_FANFARE.heal,
  [GEN4_FANFARE.levelUp]: JOHTO_FANFARE.levelUp,
  [GEN4_FANFARE.evolved]: JOHTO_FANFARE.evolved,
  [GEN4_BGM.evolution]: JOHTO_BGM.evolution
}

/** Numéros de son que le jeu demande (table des chansons GBA) -> séquence de HeartGold. */
export const JOHTO_ALIAS: Readonly<Record<number, string>> = Object.fromEntries(
  Object.entries(GEN4_ALIAS).map(([id, name]) => [id, RENAMED[name] ?? name])
)

// Drapeaux et variables des scripts d'Unys renumérotés pour le moteur, comme sinnohFlags pour la 4e génération.
// Les temporaires (drapeaux 0x4000 à 0x403F, variables 0x4000 à 0x401F) tombent sur les numéros que
// clearTempFieldData efface à chaque changement de carte.
import { SINNOH_LOCAL_FLAG_HIGH, SINNOH_VAR_SHIFT } from './sinnohFlags'

export const UNYS_FLAG_BASE = 0x70000
// Le jeu éteint les drapeaux 1 à 0x63 en entrant dans une zone : gardés à part, clearTempFieldData les efface aussi.
const LOCAL_BASE = 0x6f000
const LOCAL_END = 0x64
export const isUnysLocalFlag = (f: number): boolean => f > LOCAL_BASE && f < LOCAL_BASE + LOCAL_END
const TEMP_FIRST = 0x4000
const TEMP_COUNT = 64
const LOW_LOCAL = 31 // les 31 premiers : 1 à 0x1F ; les 33 autres : 0x30020 à 0x30040

/** 0 = aucun drapeau (toujours éteint, comme dans le jeu). */
export function unysFlag(n: number): number {
  if (!n) return 0
  if (n < LOCAL_END) return LOCAL_BASE + n
  const temp = n - TEMP_FIRST
  if (temp >= 0 && temp < TEMP_COUNT) return temp < LOW_LOCAL ? temp + 1 : SINNOH_LOCAL_FLAG_HIGH + 0x20 + temp - LOW_LOCAL
  return UNYS_FLAG_BASE + n
}

/** Variable de script (0x4000 et plus) ; en dessous : une valeur, rendue telle quelle. */
export function unysVar(n: number): number {
  if (n < 0x4010 || n >= 0xc000) return n
  if (n < 0x8000) return n + SINNOH_VAR_SHIFT
  if (n === 0x8011) return 0x800f // personnage à qui l'on parle
  return n + 0x100 // propres au script : à l'écart de celles que le moteur remplit (0x8000 à 0x801F)
}

// Dresseur battu : drapeau 0x5F0 + numéro dans le jeu ; le moteur lit 0x500 + son propre numéro.
const BEATEN = 0x5f0
export const UNYS_TRAINER = UNYS_FLAG_BASE + BEATEN - 0x500
export const unysBeaten = (trainer: number): number => unysFlag(BEATEN + trainer)

/** Drapeau du moteur -> numéro de la ROM (un script le range dans une variable de 16 bits) ; 0 s'il n'est pas d'Unys. */
export function unysFlagBack(f: number): number {
  if (f > UNYS_FLAG_BASE) return f - UNYS_FLAG_BASE
  if (isUnysLocalFlag(f)) return f - LOCAL_BASE
  if (f >= 1 && f <= LOW_LOCAL) return TEMP_FIRST + f - 1
  const high = f - SINNOH_LOCAL_FLAG_HIGH - 0x20
  return high >= 0 && high < TEMP_COUNT - LOW_LOCAL ? TEMP_FIRST + LOW_LOCAL + high : 0
}

/** Drapeaux que le reste du jeu lit sous un autre numéro : premier monstre, Dex, chaussures de course. */
export const UNYS_SYSTEM = { mon: UNYS_FLAG_BASE + 2401, dex: UNYS_FLAG_BASE + 2402, shoes: UNYS_FLAG_BASE + 2403 } as const

/** Drapeau à nous (la ROM compte moins de 0x1000 drapeaux) : le Dex national a été donné. */
export const UNYS_NATIONAL = UNYS_FLAG_BASE + 0x7001

/** Allumé par le jeu tant que quelqu'un accompagne le joueur. */
export const UNYS_PAIRED = UNYS_FLAG_BASE + 2406
/** Cadeaux remis une seule fois par partie (commandes 753 et 754, indices 0 à 7). */
export const UNYS_ONCE = UNYS_FLAG_BASE + 0x7010

/** Variables à nous, hors de celles de la ROM (gardées dans la partie). */
export const UNYS_RESERVED = 0x7e00 // script à lancer dès que le joueur est libre (commande 33), 0 = aucun
export const UNYS_PAIR = { zone: 0x7e01, script: 0x7e02, actor: 0x7e03, trainer: 0x7e04, keep: 0x7e05 } as const // partenaire qui suit (zone + 1 ; absent : aucun)
/** Numéro d'acteur du partenaire, dans les scripts. */
export const UNYS_PARTNER = 254

/** Évènements qui changent des morceaux de carte (commande 218), un bit chacun ; la ROM les compte à partir de la condition 3. */
export const UNYS_MATRIX = 0x7e06
export const UNYS_COASTER = 0x7e0a // à 0x7e0d : 4 aiguillages des montagnes russes (0 ou 1) ; 0x7e08 et 0x7e09 comptent les jours (unysDaily)
const FIRST_EVENT = 3
export const unysMatrixEvents = (vars: Record<number, number>): number[] => Array.from({ length: 16 }, (_, i) => i).filter((i) => ((vars[UNYS_MATRIX] ?? 0) >> i) & 1).map((i) => i + FIRST_EVENT)

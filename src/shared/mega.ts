// Méga-Évolutions : conditions, objets (bracelet et Méga-Gemmes), dons des champions d'arène et adversaires. Logique pure.
import { hasRecentGens } from './battleRules'
import type { Difficulty } from './difficulty'
import { GEN7_PLAYABLE } from './gen7Gate'
import { tr } from './lang/tr'

/** clés du Sac `item:N` : N = base + numéro d'objet d'Ultra-Soleil (celui du simulateur) */
export const MEGA_ITEM_BASE = 0x3000
export const MEGA_ITEM_END = MEGA_ITEM_BASE + 0x1000
/** « Méga-Bracelet » d'Ultra-Soleil */
export const BRACELET_ITEM = 744
export const BRACELET_NUM = MEGA_ITEM_BASE + BRACELET_ITEM

export const isMegaItem = (num: number): boolean => num > MEGA_ITEM_BASE && num < MEGA_ITEM_END
export const isMegaKey = (key: string | undefined): boolean => !!key && key.startsWith('item:') && isMegaItem(Number(key.slice(5)))
export const megaKey = (item: number): string => `item:${MEGA_ITEM_BASE + item}`
export const BRACELET_KEY = megaKey(BRACELET_ITEM)

export interface MegaState {
  stones: number // gemmes déjà choisies chez les champions
  bracelet?: boolean
  leaders?: string[] // champions qui ont donné un badge : « région:groupe:carte:objet »
}

/** Les deux conditions qui ne sont pas le bouton. `ultra` : les règles de la partie sont de 6e génération ou plus. */
export const megaPossible = (random: { gens: number[] } | null | undefined, ultra: boolean): boolean => GEN7_PLAYABLE && ultra && hasRecentGens(random)

/** Pourquoi le bouton est grisé ; null = il ne l'est pas. */
export function megaBlocked(random: { gens: number[] } | null | undefined, ultra: boolean): string | null {
  if (!hasRecentGens(random)) return tr('Il faut la 6e ou la 7e génération cochée dans le Random.', 'Needs the 6th or 7th generation ticked in the Random settings.')
  if (!ultra) return tr('Il faut les règles de combat « Ultra-Soleil ».', 'Needs the “Ultra Sun” battle rules.')
  return null
}

export const FIRST_GIFT_BADGES = 3

/** Ce qu'un champion doit encore au joueur : le bracelet, et le nombre de gemmes à choisir. */
export function giftsDue(badges: number, state: MegaState | undefined, hasBracelet: boolean): { bracelet: boolean; stones: number } {
  if (badges < FIRST_GIFT_BADGES) return { bracelet: false, stones: 0 }
  return { bracelet: !state?.bracelet && !hasBracelet, stones: Math.max(0, badges - (FIRST_GIFT_BADGES - 1) - (state?.stones ?? 0)) }
}

/** Les adversaires importants ont une Méga à partir de ce nombre de badges du joueur. */
export const FOE_BADGES: Record<Difficulty, number> = { normal: 5, hard: 3, hardcore: 3 }
export const foeMegaAllowed = (difficulty: Difficulty, badges: number): boolean => badges >= FOE_BADGES[difficulty]
/** Hardcore : un monstre est remplacé quand personne dans l'équipe n'a de Méga. */
export const foeMegaForced = (difficulty: Difficulty): boolean => difficulty === 'hardcore'

// Classes de dresseurs importants (champions, rival, chefs d'équipe ennemie, Conseil 4, Maître), par jeu.
// Numéros de classe des fiches de dresseurs, vérifiés contre les noms de classe lus dans les ROM (mega.test).
export const BOSS_CLASSES = {
  kanto: [81, 83, 84, 87, 89, 90],
  hoenn: [13, 31, 32, 38, 50, 53],
  sinnoh: [62, 63, 64, 65, 66, 67, 68, 69, 74, 75, 76, 77, 78, 79, 86],
  johto: [23, 66, 67, 70, 72, 73, 74, 75, 76, 86, 87, 88, 89, 98, 103, 104, 105, 106, 107, 108, 110, 112, 116, 124]
} as const
/** Blanc 2 : rang de la classe dans la table des musiques de combat (champions, Conseil, Maître, rivaux, chefs). */
export const UNYS_BOSS_RANKS: readonly number[] = [0, 1, 2, 3, 5, 8, 9, 12, 13]

export const isBossClass = (game: keyof typeof BOSS_CLASSES, cls: number): boolean => (BOSS_CLASSES[game] as readonly number[]).includes(cls)

// De quel jeu viennent les combats, par packs indissociables (affichage seulement, les règles ne changent pas) :
// - battle : monstres, terrain et animations d'attaque (entrée, envoi, rappel, capture) ; « auto » suit le jeu joué
//   ET les générations cochées ;
// - frames : cadres de combat (PV, menus) et boîtes de dialogue ; « game » = le jeu joué, sans lien avec les générations.
import type { SpriteSource } from './dsRom'

export type GameId = 'kanto' | 'hoenn' | 'sinnoh' | 'johto' | 'unys'
export type BattleStyle = GameId | 'ultra'
export type BattleChoice = 'auto' | BattleStyle

export const BATTLE_STYLES: readonly BattleStyle[] = ['kanto', 'hoenn', 'sinnoh', 'johto', 'unys', 'ultra']

/** dernière génération que chaque style sait montrer */
export const STYLE_GENS: Record<BattleStyle, number> = { kanto: 3, hoenn: 3, sinnoh: 4, johto: 4, unys: 5, ultra: 7 }

export const isGbaStyle = (s: BattleStyle | undefined): s is 'kanto' | 'hoenn' => s === 'kanto' || s === 'hoenn'
export const isGen4Style = (s: BattleStyle | undefined): s is 'sinnoh' | 'johto' => s === 'sinnoh' || s === 'johto'
export const isDsGame = (g: GameId): boolean => g === 'sinnoh' || g === 'johto' || g === 'unys'

/**
 * Le choix retenu. Sans choix enregistré, l'ancien réglage des images est converti : « Ultra-Soleil » reste
 * Ultra-Soleil ; le reste devient « auto » (« ds » était aussi la valeur posée d'office : on ne peut pas la
 * distinguer d'un vrai choix).
 */
export function battleChoice(stored: { battle?: unknown; sprites?: SpriteSource }): BattleChoice {
  const b = stored.battle
  if (b === 'auto' || BATTLE_STYLES.includes(b as BattleStyle)) return b as BattleChoice
  return stored.sprites === 'usum' ? 'ultra' : 'auto'
}

export interface BattleStyleInput {
  region: GameId
  /** génération la plus haute cochée dans le Random de la partie ; 0 sans Random */
  topGen: number
  /** ROM présentes (celle du jeu joué comprise ou non : sans importance) */
  has: Partial<Record<BattleStyle, boolean>>
  choice: BattleChoice
}

export interface ResolvedBattle {
  style: BattleStyle
  /** choix du joueur non utilisé (ROM absente ou générations qu'il ne sait pas montrer) : à griser */
  denied?: BattleStyle
}

/** ce que les réglages montrent */
export interface BattleStyleView {
  choice: BattleChoice
  /** ce que « Automatique » donne en ce moment */
  auto: BattleStyle
  options: { id: BattleStyle; title: string; denied: 'rom' | 'gens' | null }[]
}

/** styles essayés dans cet ordre quand le jeu joué ne suffit pas : le plus petit qui sait */
const LARGER: BattleStyle[] = ['sinnoh', 'johto', 'unys', 'ultra']

/** Pourquoi un style ne peut pas être choisi : sa ROM manque, ou il ne montre pas les générations cochées. */
export const denial = (style: BattleStyle, has: BattleStyleInput['has'], topGen: number): 'rom' | 'gens' | null =>
  !has[style] ? 'rom' : STYLE_GENS[style] < topGen ? 'gens' : null

export function resolveBattle({ region, topGen, has, choice }: BattleStyleInput): ResolvedBattle {
  const auto = (): BattleStyle => (STYLE_GENS[region] >= topGen ? region : (LARGER.find((s) => has[s] && STYLE_GENS[s] >= topGen) ?? region))
  if (choice === 'auto') return { style: auto() }
  return denial(choice, has, topGen) === null ? { style: choice } : { style: auto(), denied: choice }
}

/**
 * Arène : 3D avec la ROM Ultra-Soleil si le joueur a choisi « Ultra-Soleil » ou « Automatique » ; un autre style
 * choisi exprès reste en 2D, sauf avec une génération 6 ou 7 cochée (la 2D ne sait pas les montrer).
 */
export const arenaIn3d = (choice: BattleChoice, ultra: boolean, topGen: number): boolean =>
  ultra && (topGen > STYLE_GENS.unys || choice === 'auto' || choice === 'ultra')

/** le combat s'affiche en 3D */
export const in3d = (battle: ResolvedBattle): boolean => battle.style === 'ultra'

/**
 * Le style que l'écran de combat 2D doit demander. undefined = l'affichage habituel du jeu joué, sans rien changer :
 * c'est le cas en « auto » dans une région DS (y compris les duels), et pour la 3D (dont le repli reste l'habituel).
 */
export function screenStyle(battle: ResolvedBattle, o: { region: GameId; choice: BattleChoice; pvp: boolean }): Exclude<BattleStyle, 'ultra'> | undefined {
  if (battle.style === 'ultra') return undefined
  const followed = o.choice === 'auto' || battle.denied !== undefined
  if (followed && isDsGame(o.region) && (battle.style === o.region || o.pvp)) return undefined
  return battle.style
}

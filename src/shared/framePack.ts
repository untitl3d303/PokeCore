// Pack « Cadres et dialogues » : de quel jeu viennent les boîtes de PV, le menu et la boîte de texte du combat, la boîte
// de dialogue et les menus de choix de la carte, avec la police de ce jeu. Affichage seulement. « hud » = le style de
// l'interface, « game » = le jeu joué.
import type { BattleStyleView, GameId } from './battleStyle'
import type { BattleUi } from './battleUi'
import type { DsUi } from './dsUi'

export type FrameGame = GameId
export type FramePack = 'game' | FrameGame
export type FramesChoice = 'hud' | FramePack

export const FRAME_GAMES: readonly FrameGame[] = ['kanto', 'hoenn', 'sinnoh', 'johto', 'unys']

export const normalizeFramePack = (v: unknown): FramePack => (FRAME_GAMES.includes(v as FrameGame) ? (v as FrameGame) : 'game')

/** Le choix montré dans les réglages : un ancien réglage « HUD » reste HUD, un ancien « ROM » devient « game ». */
export const framesChoice = (d: { modernHud: boolean; framePack: FramePack }): FramesChoice => (d.modernHud ? 'hud' : d.framePack)

export const framesSettings = (choice: FramesChoice): { modernHud: boolean; framePack?: FramePack } =>
  choice === 'hud' ? { modernHud: true } : { modernHud: false, framePack: choice }

/** Le jeu dont il faut emprunter les cadres ; null = rien à emprunter (HUD, jeu joué, ou le jeu choisi est celui joué). */
export function borrowedFrames(choice: FramesChoice, region: GameId): FrameGame | null {
  return choice === 'hud' || choice === 'game' || choice === region ? null : choice
}

/** Ce que les réglages montrent : les mêmes noms de jeux que pour « Combats », grisés si la ROM manque. */
export interface FramePackView {
  options: { id: FrameGame; title: string; denied: 'rom' | null }[]
}

export const framePackView = (battle: BattleStyleView, has: Partial<Record<FrameGame, boolean>>): FramePackView => ({
  options: battle.options.flatMap((o) => (o.id === 'ultra' ? [] : [{ id: o.id, title: o.title, denied: has[o.id] ? null : ('rom' as const) }]))
})

/** Ce qu'un jeu emprunté fournit : l'écran GBA (Rouge Feu, Émeraude) ou l'habillage DS (les trois autres). */
export interface FramePackData {
  ui?: BattleUi
  ds?: DsUi
}

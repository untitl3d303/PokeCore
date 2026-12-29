// Pack « Cadres et dialogues » côté écran : quand le jeu choisi n'est pas celui qu'on joue, ses images et sa police sont
// lues dans sa ROM et remplacent celles des boîtes (combat, dialogue, choix). Les écrans Équipe, Sac, PC et boutique
// gardent l'habillage du jeu joué.
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { BattleUi } from '@shared/battleUi'
import { wrapDs } from '@shared/dsImg'
import { DS_DIALOG } from '@shared/dsUi'
import { borrowedFrames, framesChoice, type FrameGame } from '@shared/framePack'
import type { Region } from '@shared/game'
import { romHud } from '@shared/romHud'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { decodeDsImages, withFrame, type DsSkin } from './dsSkin'
import { wrapGameText } from './gameText'
import { getPlayRegion, onRomRegionChange } from './neighbors'
import type { UnysSkinKit } from './unysKit'
import type { UnysArt } from '@shared/unysMenus'
import type { Img } from '@shared/dsImg'

export interface Borrowed {
  game: FrameGame
  ui?: BattleUi // Rouge Feu, Émeraude
  skin?: DsSkin // Platine, HeartGold, Blanc 2
}

const loaded = new Map<FrameGame, Borrowed | null>()
const asked = new Set<FrameGame>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((l) => l())
let turn = 0

const wanted = (): FrameGame | null => borrowedFrames(framesChoice(getDisplay()), getPlayRegion())

function load(game: FrameGame): void {
  if (asked.has(game)) return
  asked.add(game)
  const mine = turn
  const set = (v: Borrowed | null): void => {
    if (mine !== turn) return
    loaded.set(game, v)
    emit()
  }
  void Promise.resolve(window.api.framePack?.(game) ?? null)
    .then(async (p) => set(!p ? null : p.ds ? { game, skin: (await decodeDsImages(p.ds)) as DsSkin } : { game, ui: p.ui }))
    .catch(() => set(null))
}

// Autre partie ou autre ROM : relu à la prochaine demande. Les images gardées servent en attendant : elles ne viennent
// pas du jeu joué, et un premier message ne doit pas arriver sans son cadre.
onRomRegionChange(() => {
  turn++
  asked.clear()
  emit()
})

function subscribe(l: () => void): () => void {
  listeners.add(l)
  const off = subscribeDisplay(l)
  return () => {
    listeners.delete(l)
    off()
  }
}

// le numéro de cadre choisi pour ce jeu, habillé une fois par choix
const dressed = new WeakMap<DsSkin, Map<number, DsSkin>>()
function chosen(b: Borrowed, n: number): Borrowed {
  if (!b.skin || !n) return b
  let by = dressed.get(b.skin)
  if (!by) dressed.set(b.skin, (by = new Map()))
  let skin = by.get(n)
  if (!skin) by.set(n, (skin = withFrame(b.skin, n)))
  return { ...b, skin }
}

/** null : rien d'emprunté (HUD, jeu joué, ROM absente) ; undefined : lecture en cours. */
export function useBorrowedFrames(): Borrowed | null | undefined {
  const game = useSyncExternalStore(subscribe, wanted)
  const value = useSyncExternalStore(subscribe, () => (game ? loaded.get(game) : null))
  const frame = useSyncExternalStore(subscribe, () => (game === 'sinnoh' || game === 'johto' ? getDisplay().frames[game] : 0))
  useEffect(() => {
    if (game) load(game)
  })
  return useMemo(() => (value ? chosen(value, frame) : value), [value, frame])
}

/** Le jeu dont viennent les cadres : celui du numéro de cadre choisi par le joueur. */
export function useFrameRegion(): Region {
  return useBorrowedFrames()?.game ?? getPlayRegion()
}

const unysKit = (skin: DsSkin): UnysSkinKit | null => {
  const art = (skin as unknown as { unys?: UnysArt<Img> }).unys
  return art ? { art, font: skin.fonts.system, frame: skin.frames.menu, cursor: skin.frames.cursor } : null
}

/** Habillage DS du combat (bande, cadres de PV, tableau de niveau) : celui du pack, sinon celui du jeu joué. */
export function useBandSkins(screenDs: DsSkin | null | undefined, screenUnys: UnysSkinKit | null): { ds: DsSkin | null | undefined; unys: UnysSkinKit | null; pack: boolean } {
  const b = useBorrowedFrames()
  const kit = useMemo(() => (b?.skin ? unysKit(b.skin) : null), [b])
  if (b === null) return { ds: screenDs, unys: screenUnys, pack: false }
  return { ds: b === undefined ? undefined : b.skin && !b.skin.socle ? b.skin : null, unys: kit, pack: true }
}

/** Écran de combat GBA du pack ; les Balls lancées restent celles du combat. */
export function useBandUi(ui: BattleUi | null): BattleUi | null {
  const b = useBorrowedFrames()
  return useMemo(() => (b?.ui ? { ...b.ui, balls: ui?.balls ?? b.ui.balls, particles: ui ? ui.particles : b.ui.particles } : ui), [b, ui])
}

/** Fenêtres et police DS des dialogues et des choix (Blanc 2 compris). */
export function useBandSocle(screen: DsSkin | null | undefined): DsSkin | null | undefined {
  const b = useBorrowedFrames()
  return b ? (b.skin ?? null) : screen
}

/**
 * Page d'un dialogue écrite pour la boîte d'un autre jeu : si elle n'y tient pas en deux lignes, elle est montrée en
 * plusieurs fois au lieu de perdre son début.
 */
export function paginatePage(page: string): string[] {
  const game = wanted()
  const b = game ? loaded.get(game) : null
  if (!b) return [page]
  const text = page.replace(/\v/g, ' ')
  const lines = b.skin
    ? wrapDs(b.skin.fonts.message, text, (b.skin.dialogAt ?? DS_DIALOG).textWidth)
    : b.ui?.fontNormal
      ? wrapGameText(b.ui.fontNormal, text, romHud(b.ui.game).dialog.wrap)
      : []
  if (lines.length <= 2) return [page]
  return Array.from({ length: Math.ceil(lines.length / 2) }, (_, i) => lines.slice(i * 2, i * 2 + 2).join(' '))
}


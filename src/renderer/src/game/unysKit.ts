// Images et police des écrans de menu de Blanc 2 côté interface ; null hors d'Unys, en HUD moderne ou pendant la lecture.
import type { UnysArt, UnysKit } from '@shared/unysMenus'
import type { Img } from '@shared/dsImg'
import { useDsSocle } from './dsSkin'
import { inUnys } from './unysTalk'

export type UnysSkinKit = UnysKit & { frame: Img; cursor: Img }

export function useUnysKit(): UnysSkinKit | null {
  const skin = useDsSocle()
  const art = (skin as unknown as { unys?: UnysArt<Img> } | null | undefined)?.unys
  return skin && art && inUnys() ? { art, font: skin.fonts.system, frame: skin.frames.menu, cursor: skin.frames.cursor } : null
}

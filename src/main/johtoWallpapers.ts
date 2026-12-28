// Ajoute à la vue du PC les fonds de Boîte débloqués chez M. Primo (HeartGold) ; ailleurs la vue ne change pas.
import type { SaveData } from '@shared/mon'
import { unlockedWallpapers, type PcView } from '@shared/pcStorage'
import { BONUS_WALLPAPERS, hgssBonusWallpaper } from './nds/hgss/hgssWallpapers'
import { isHgss } from './nds/hgss/hgssRom'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'

export async function withWallpapers(view: PcView, save: SaveData): Promise<PcView> {
  const got = isJohto() ? unlockedWallpapers(save, BONUS_WALLPAPERS) : []
  if (!got.length) return view
  const rom = await platinumRom()
  if (!rom || !isHgss(rom)) return view
  const list = got.flatMap((id) => {
    const url = hgssBonusWallpaper(rom, id)
    return url ? [{ id, url }] : []
  })
  const box = save.pc.wallpapers?.[save.pc.current] ?? null
  return list.length ? { ...view, walls: { list, current: box } } : view
}

// Carte de Sinnoh affichée : ses portes et son décor animé arrivent ensuite et s'ajoutent à la scène en cours.
import type { MapData } from '@shared/maps'
import { decodeCached } from './neighbors'
import type MapScene from './MapScene'
import { setDsHeal } from './dsHealFx'

/** `scene` : la scène si elle montre toujours cette carte, sinon null (les données restent gardées avec la carte). */
export async function loadSinnohMoving(map: MapData, group: number, index: number, scene: () => MapScene | null): Promise<void> {
  const shown = scene()
  if (shown) setDsHeal(shown, map.dsHeal)
  if (!map.sinnohAnimPending) return
  const moving = await window.api.sinnohMoving(group, index).catch(() => null)
  if (!moving) return
  delete map.sinnohAnimPending
  map.sinnohAnim = moving.anim ?? undefined
  map.doors = moving.doors ?? undefined
  map.dsHeal = moving.heal
  const now = scene()
  if (now) setDsHeal(now, map.dsHeal)
  const image = map.doors ? await decodeCached(map.doors.pngBase64).catch(() => null) : null
  scene()?.addMoving(map.doors && image ? { info: map.doors, image } : null, map.sinnohAnim)
}

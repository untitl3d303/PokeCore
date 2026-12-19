// Arbres à baies sur la carte (Émeraude) : objets repérés par leur script (il commence par le special de lecture des données),
// images par baie, états à l'heure du PC (main/berries). Rien pour les autres jeux : berryView renvoie null.
import { BERRY_FRAME_H, BERRY_FRAME_W, BERRY_SHEET_FRAMES, EM_BERRY_DATA, berrySpriteId, type TreesView } from '@shared/berryTree'
import type { ObjectEvent } from '@shared/maps'
import { ROM_BASE } from '@shared/scriptIr'
import { decodeCached } from './neighbors'
import type { SpriteImage } from './MapScene'

export interface BerryField {
  trees: TreesView
  sprites: Record<number, SpriteImage>
}

type Scripts = Record<string, unknown[][]> | undefined

export const isBerryObject = (o: ObjectEvent, scripts: Scripts): boolean => !!scripts?.[String(o.script - ROM_BASE)]?.some((i) => i[0] === 'special' && i[1] === EM_BERRY_DATA)

// Une carte et ses voisines demandent la vue des arbres presque en même temps : une seule demande au processus principal
// (et pas une par carte, qui s'attendaient l'une l'autre pendant le passage d'un bord).
let lastView: { at: number; p: ReturnType<typeof window.api.berryView> } | null = null
const viewNow = (): ReturnType<typeof window.api.berryView> => {
  const now = Date.now()
  if (!lastView || now - lastView.at > 1500) lastView = { at: now, p: window.api.berryView() }
  return lastView.p
}

export async function loadBerryField(objects: ObjectEvent[], scripts: Scripts): Promise<BerryField | null> {
  if (!objects.some((o) => isBerryObject(o, scripts))) return null
  const v = await viewNow()
  if (!v) return null
  const sprites: Record<number, SpriteImage> = {}
  await Promise.all(
    Object.entries(v.sheets).map(async ([berry, b64]) => {
      sprites[berrySpriteId(Number(berry))] = { image: await decodeCached(b64), width: BERRY_FRAME_W, height: BERRY_FRAME_H, frames: BERRY_SHEET_FRAMES }
    })
  )
  return { trees: v.trees, sprites }
}

// Les arbres deviennent des objets sans vue de dresseur ; l'image et le stade sont posés par la scène (setBerryTrees)
export function markBerryObjects(objs: ObjectEvent[], scripts: Scripts, field: BerryField | null): ObjectEvent[] {
  if (!field) return objs
  return objs.map((o) => (isBerryObject(o, scripts) ? { ...o, berryTree: o.sight, trainer: false, sight: 0, graphicsId: berrySpriteId(field.trees[o.sight]?.berry ?? 1) } : o))
}

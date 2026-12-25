// Bloc remplacé par un script (setmetatile) : comme dans le jeu, la case prend la collision ET la nature (comportement) du
// nouveau bloc. Sans la nature, un escalier ouvert reste une pente glissante et une grotte ouverte ne mène nulle part.
export interface SwapMap { collision: number[]; wildAttr?: number[] }
export interface SwapMeta { ids: number[]; coll: number[]; beh?: number[] }

// `attr` / `coll` : valeurs imposées (autre mise en page de la carte). Faux = bloc inconnu, rien ne change.
export function swapTile(map: SwapMap, meta: SwapMeta, i: number, id: number, impassable: boolean, attr?: number, coll?: number): boolean {
  const k = meta.ids.indexOf(id & 0x3ff)
  if (k < 0) return false
  map.collision[i] = coll ?? (impassable ? 1 : meta.coll[k])
  if (map.wildAttr) {
    if (attr !== undefined) map.wildAttr[i] = attr
    else if (meta.beh) map.wildAttr[i] = (map.wildAttr[i] & ~0x1ff) | meta.beh[k] // le type de rencontre de la case reste
  }
  return true
}

// Monture de Surf d'Unys : un petit modèle 3D posé sous le personnage, rangé dans l'archive des effets du
// terrain. Trouvé par son nom ; dessiné en image comme celui de Sinnoh (une unité = un pixel).
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { unpacked, type NdsRom } from '../ndsRom'

export { drawMount as drawGen5Mount } from '../gen4/gen4SurfMount'

const EFFECTS = 'a/0/7/4'
const MODEL_NAME = 'sea_ride'
// le jeu la fait flotter de 0 à 3 unités au-dessus de l'eau : on la dessine à mi-course, sinon l'eau la coupe
const BOB = 2

export function gen5SurfMountModel(rom: NdsRom): DsModel | null {
  for (const f of rom.narc(EFFECTS)) {
    const b = unpacked(f)
    if (b.toString('latin1', 0, 4) !== 'BMD0' || !b.includes(MODEL_NAME)) continue
    const m = parseBmd(b)
    if (m?.name === MODEL_NAME) return { ...m, parts: m.parts.map((p) => ({ ...p, pos: p.pos.map((v, i) => (i % 3 === 1 ? v + BOB : v)) })) }
  }
  return null
}

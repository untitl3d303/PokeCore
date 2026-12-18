// Mangeoires à blocs du Parc Safari de Hoenn côté hôte : case devant le joueur, liste des blocs du Coffret, pose.
import { EM_FEEDER_FRONT, EM_FEEDER_PLACE } from '@shared/safari'

const VAR_RESULT = 0x800d
const NONE = 0xffff // « aucune mangeoire » / « annulé » (valeur de la ROM)

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
}

export const isSafariFeederSpecial = (id: number): boolean => id === EM_FEEDER_FRONT || id === EM_FEEDER_PLACE

// GetPokeblockFeederInFront : VAR_RESULT = rang de la mangeoire (ou 0xFFFF) et {STR_VAR_1} = le mot du jeu ;
// OpenPokeblockCaseOnFeeder : le Coffret s'ouvre (liste), le bloc choisi est posé ; vide ou annulé : 0xFFFF.
export async function safariFeederSpecial(
  id: number,
  ctx: Ctx | undefined,
  front: { map: number; x: number; y: number },
  chooseBlock: () => Promise<number> // ouvre le Coffret en mode choix : rang du bloc, -1 = annulé
): Promise<number> {
  let index = NONE
  let name = ''
  if (id === EM_FEEDER_FRONT) {
    const r = await window.api.safariFeederFront(front.map, front.x, front.y)
    index = r.index < 0 ? NONE : r.index
    name = r.name
  } else {
    const blocks = await window.api.safariBlocks()
    const pick = blocks.length ? await chooseBlock() : -1
    if (pick >= 0) {
      const r = await window.api.safariFeederPlace(front.map, front.x, front.y, pick)
      index = r.index < 0 ? NONE : r.index
      name = r.name
    }
  }
  if (ctx) {
    ctx.vars[VAR_RESULT] = index
    ctx.buffers[0] = name
  }
  return index
}

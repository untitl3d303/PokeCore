// Films, murs et ascenseurs de Johto : traduction des commandes. Essayé avant les autres sujets.
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const own = (n: number): number => HGSS_OWN + n
const BAG_BANK = 10 // « impossible de descendre » (rang 57)
const MENU_BANK = 191 // « Étage : » (16) et le nom retenu dans le tampon 0 (17)

export const translateFilms: Translate = (t) => {
  const { c, a, v, push, text } = t
  switch (c.cmd) {
    // Piste Cyclable (jumelle 0xba) : vélo verrouillé ou non
    case 0xc9: return push(['jf_road', a[0], text(BAG_BANK, 57)])
    // petit film de Ho-Oh (0) ou de Lugia (1)
    case own(0x305): return push(['jf_legend', a[0]])
    // ascenseurs : lampes et sonnerie (jumelle 0x1e8), fenêtre « Étage : » (jumelle 0xf2), fermée par 0xFFFF
    case 0x23c: return push(['jf_elevator', v(0), v(1)])
    case 0x11d: return push(['dsx_floor', text(MENU_BANK, 16), text(MENU_BANK, 17)])
    case 0x28: return a[1] === 0xffff ? push(['setvar', v(0), a[1]], ['dsx_floorclose']) : null
  }
  return null
}

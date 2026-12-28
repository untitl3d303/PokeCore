// Pokéathlon : points, relevés, boutiques, jus et écrans du Dôme ; les coupes sont refusées poliment.
import type { IrInstr } from '../../../../shared/scriptIr'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'
import { JUICE_TEXT_BANK } from '../hgssJuiceRom'

const own = (n: number): number => HGSS_OWN + n
const TEMP = 0x8fe2 // variable temporaire (non sauvegardée)
const FAREWELL = 10 // script commun du comptoir : réplique d'au revoir
export const ATHLON_CLOSED = { cup: 0 } as const

export const translateAthlon: Translate = ({ c, a, v, bank, push, text }) => {
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  switch (c.cmd) {
    case own(0x7a): return op('joathlonpoints', 1, v(0), 0) // donner
    case own(0x7b): return op('joathlonpoints', 2, v(0), 0) // retirer
    case own(0x7c): return op('joathlonpoints', 3, v(1), v(0)) // assez ? (réponse, nombre)
    case own(0x2d4): return op('joathlonrecord', v(0), v(1))
    case own(0x2d5): return op('joathlonrecadd', v(0), v(1))
    case own(0x303): return push(['dsnatdex', TEMP, 1] as unknown as IrInstr, ['joathlonshop', TEMP] as unknown as IrInstr)
    case own(0x304): return push(['joathloncards'] as unknown as IrInstr) // vente des Cartes Mémo
    case own(0x342): return push(['dsnatdex', TEMP, 1] as unknown as IrInstr, ['joathlonleft', v(0), TEMP] as unknown as IrInstr)
    case own(0x343): return op('joathloncardcount', v(0)) // cartes déjà reçues
    case own(0x2c8): return op('joathlonboard', a[0] ?? 0) // 1 médailles, 0 records des parcours
    case own(0x2e4): return push(['joathlondrink', v(0), v(1)] as unknown as IrInstr) // boire le jus choisi
    case own(0x2e5): { // étiquette du jus : propriétaire, goût (textes de la Boîte Noigrume), prix, force, onctuosité
      const owner = ['dsstr', 0, text(JUICE_TEXT_BANK, 14), 1, v(1)]
      const taste = ['dsstr', 1, text(JUICE_TEXT_BANK, 19), 1, 0x8fe3]
      return push(['joathlonlabel', v(0), v(1), v(2), v(3)] as unknown as IrInstr, owner as unknown as IrInstr, taste as unknown as IrInstr)
    }
    case own(0x2e9): { // nom de la coupe choisie : aucune coupe n'a encore ses trois épreuves
      push(['joathlonclosed', ATHLON_CLOSED.cup] as unknown as IrInstr, ['waitbuttonpress'], ['message', text(bank, FAREWELL)])
      push(['waitbuttonpress'], ['closemessage'], ['releaseall'], ['end'])
      return 'end'
    }
    case own(0x2e7): return op('joathlondata', v(0)) // écran des données, par catégorie
    // statues de la salle, dalles sonores : rien à montrer
    case own(0x2e8): case own(0x2d6): return undefined
  }
  return null
}

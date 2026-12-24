// Boîte Mode de Platine : donner, compter, reprendre des accessoires et des fonds, les nommer, et le troc contre des baies.
// HeartGold numérote ses commandes autrement : rien ici.
import { FIRST_BERRY_DS } from '../../../../shared/sinnohBerries'
import type { Translate } from './types'

export const translateFashion: Translate = (t) => {
  if (t.stdMsg) return null
  const { c, a, v, isVar, push, text } = t
  // le nom d'un accessoire ou d'un fond : [emplacement, numéro]
  const name = (bank: 'accessories' | 'backdrops'): 'stop' | undefined => {
    const n = t.items()?.fashion?.[bank] ?? -1
    return n < 0 ? 'stop' : push(['dsstr', a[0], text(n, 0), v(1), isVar(1) ? 1 : 0])
  }
  switch (c.cmd) {
    case 0x1d2: return push(['dsaccadd', v(0), v(1)])
    case 0x1d3: return push(['dsaccfit', v(0), v(1), v(2)])
    case 0x279: return push(['dsaccremove', v(0), v(1)])
    case 0x1d5: return push(['dsbackadd', v(0)])
    case 0x1d6: return push(['dsbackhas', v(0), v(1)])
    case 0x26c: return push(['dsaccmassage', v(0)])
    case 0x261: case 0x343: return name('accessories')
    case 0x273: return name('backdrops')
    case 0x257: {
      const items = t.items()
      const bank = items?.fashion?.accessories ?? -1
      if (!items?.accShop?.length || bank < 0) return undefined
      const trades = items.accShop.flatMap((s) => [s.id, FIRST_BERRY_DS + s.berry, s.count])
      return push(['dsaccshop', text(bank, 0), text(items.banks.items, 0), ...trades])
    }
  }
  return null
}

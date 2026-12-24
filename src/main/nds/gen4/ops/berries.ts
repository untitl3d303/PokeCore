// Commandes des plants de baies de Platine (HeartGold numérote ses commandes autrement : rien ici).
import { BERRY_ASK, BERRY_COUNT, FIRST_BERRY_DS, FIRST_MULCH_DS } from '../../../../shared/sinnohBerries'
import type { Translate } from './types'

// lectures : commande -> action
const READ: Record<number, number> = { 0x17d: BERRY_ASK.stage, 0x17e: BERRY_ASK.item, 0x17f: BERRY_ASK.mulchItem, 0x180: BERRY_ASK.soil, 0x181: BERRY_ASK.yield }
const DO: Record<number, number> = { 0x182: BERRY_ASK.mulch, 0x183: BERRY_ASK.plant, 0x184: BERRY_ASK.water, 0x185: BERRY_ASK.harvest }

export const translateBerries: Translate = (t) => {
  const { a, c, push, v } = t
  if (t.stdMsg) return null
  if (c.cmd === 0x346 && a.length === 1) return undefined // majuscule au début d'un nom : déjà faite par la ROM
  if (c.cmd in READ) return push(['dsberry', READ[c.cmd], v(0)])
  if (c.cmd === 0x185) return push(['dsberry', DO[c.cmd], 0])
  if (c.cmd in DO) return push(['dsberry', DO[c.cmd], v(0)])
  if (c.cmd === 0x17a) return push(['dsberrypocket', v(0), v(1)])
  if (c.cmd === 0x179) return push(['dsberrypicked', v(0)])
  if (c.cmd !== 0x178 && c.cmd !== 0x17b) return null
  const banks = t.items()?.banks
  if (!banks) return 'stop'
  if (c.cmd === 0x17b) return banks.berries < 0 ? 'stop' : push(['dsberryname', a[0], t.text(banks.berries, 0), v(1)])
  const first = a[0] === 0 ? FIRST_MULCH_DS : FIRST_BERRY_DS
  const count = a[0] === 0 ? 4 : BERRY_COUNT
  return push(['dsberrybag', a[0], ...Array.from({ length: count }, (_, i) => t.text(banks.items, first + i))])
}

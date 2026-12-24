// Petites boîtes de l'argent et des jetons des scripts : montrer, mettre à jour, fermer (Platine et HeartGold).
import { HGSS_OWN } from '../../hgss/hgssScripts'
import type { Translate } from './types'

const SHOW = 0
const HIDE = 1
const UPDATE = 2
const MONEY = 0
const COINS = 1
// HeartGold : sa boîte des jetons est la même que celle des points ; le premier paramètre dit laquelle (0 = jetons)
const HG_SHOW = HGSS_OWN + 0x74
const HG_UPDATE = HGSS_OWN + 0x76

export const translateBoxes: Translate = (t) => {
  const { a, c, v, push } = t
  const box = (action: number, kind: number, x = 0, y = 0): undefined => {
    const banks = t.items()?.banks
    const line = (bank: number | undefined, i: number | undefined): number => (bank !== undefined && bank >= 0 && i !== undefined ? t.text(bank, i) : -1)
    const value = kind === MONEY ? line(banks?.moneyBank, banks?.moneyLine) : line(banks?.coinBank, banks?.coinLine)
    const title = kind === MONEY ? line(banks?.moneyBank, (banks?.moneyLine ?? 0) - 1) : -1
    push(['dsbox', action, kind, x, y, value, title])
    return undefined
  }
  switch (c.cmd) {
    case 0x72: return box(SHOW, MONEY, v(0), v(1))
    case 0x73: return box(HIDE, MONEY)
    case 0x74: return box(UPDATE, MONEY)
    case 0x75: return box(SHOW, COINS, v(0), v(1))
    case 0x76: return box(HIDE, COINS)
    case 0x77: return box(UPDATE, COINS)
    case HG_SHOW: return a[0] === 0 ? box(SHOW, COINS, v(1), v(2)) : null
    case HG_UPDATE: return a[0] === 0 ? box(UPDATE, COINS) : null
    default: return null
  }
}

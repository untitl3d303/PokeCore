// Sceaux des Balls : Boîte à Sceaux, étals de Rivamar et éditeur du PC.
import { HGSS_OWN } from '../../hgss/hgssScripts'
import type { Translate } from './types'

export const translateSeals: Translate = (t) => {
  const { a, c, v, isVar, push, text } = t
  const arg = (i: number): [number, number] => [v(i), isVar(i) ? 1 : 0]
  // [emplacement, banque des noms, sceau] : le nom lu dans la ROM
  const name = (bank: number | undefined): 'stop' | undefined => (bank === undefined || bank < 0 ? 'stop' : push(['dssealname', a[0], text(bank, 0), ...arg(1)]))
  // HeartGold : retirer une variable d'une autre (plafond des sceaux de la ferme) ; Platine l'a dans ops/extras
  if (t.stdMsg && c.cmd === 0x27 && isVar(1)) return push(['dssub', v(0), v(1)])
  switch (c.cmd) {
    case 0x93: return push(['dssealcount', ...arg(0), v(1)])
    case 0x94: return push(['dssealgive', ...arg(0), ...arg(1)])
    case 0x2ab: return push(['dssealunique', v(0)])
    case 0xa9: return push(['dssealedit'])
    case 0x14a: return push(['dssealmart', ...arg(0)])
    case 0x2b3: return name(t.items()?.banks.seals)
    case 0x345: return name(t.items()?.banks.sealPlurals)
    case HGSS_OWN + 0x87: return push(['dssealrandom', v(0), v(1), v(2)]) // HeartGold : trois sceaux au hasard
  }
  return null
}

// Objets, argent, boutiques, textes à trous : commandes DS -> instructions « ds » (jouées par shared/sinnohRun/items).
// Les numéros d'objets restent ceux de la DS dans les variables ; la conversion se fait à la porte du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { sinnohVar } from '../../../../shared/sinnohFlags'
import { translateBoxes } from './boxes'
import type { Translate, TranslateCtx } from './types'

const STARTER_VAR = 0x4030 // monstre choisi au début
const PADDED = new Set([0x2f4]) // nombre écrit en entier dans la commande
// boutiques de décorations et d'arcade : rien à vendre ici, le script dit au revoir
const NOTHING = new Set([0x1cc, 0x149, 0x2d8, 0x2a2, 0x236, 0x4f, 0x326])

export const translateItems: Translate = (t) => {
  const { a, c, push, v, isVar } = t
  const data = (): NonNullable<ReturnType<TranslateCtx['items']>> => t.items()!
  const arg = (i: number): [number, number] => [v(i), isVar(i) ? 1 : 0]
  // [emplacement, banque, indice] : le nom lu dans la ROM
  // banque absente de la ROM (HeartGold n'en a pas pour tout) : pas faisable
  const name = (bank: number, i: number): 'stop' | undefined => (bank < 0 ? 'stop' : push(['dsstr', a[0], t.text(bank, 0), ...arg(i)]))
  const box = translateBoxes(t)
  if (box !== null) return box
  if (NOTHING.has(c.cmd)) return undefined
  // Loterie (et lots sans table lue) : pas d'équivalent ici, le script s'arrête proprement
  if (c.cmd === 0x24e || (c.cmd === 0x2a6 && !t.items()?.prizes.length)) return push(['closemessage'], ['releaseall'], ['end']) ?? 'end'
  if (c.cmd === 0x23e) return a.length > 1 ? push(['setvar', v(1), 0]) : undefined // cadeau mystère : aucun en attente
  if (!t.items()) return null
  const banks = data().banks
  switch (c.cmd) {
    case 0x6f: case 0x70: return push(['dsmoney', c.cmd === 0x6f ? 0 : 1, a[0], 0, 0])
    case 0x71: return push(['dsmoney', 2, a[1], 0, v(0)])
    case 0x1a3: return push(['dsmoney', 1, ...arg(0), 0])
    case 0x1ab: return push(['dsmoney', 2, ...arg(1), v(0)])
    case 0x78: return push(['dscoins', 2, 0, 0, v(0)])
    case 0x79: return push(['dscoins', 0, a[0], 0, 0])
    case 0x7a: return push(['dscoins', 1, a[0], 0, 0])
    case 0x2a8: return push(['dscoins', 1, ...arg(0), 0])
    case 0x276: return push(['dscoins', 3, ...arg(1), v(0)])
    case 0x2a9: return push(['dscoins', 4, ...arg(1), v(0)])
    case 0x7b: return push(['dsitem', 0, v(0), v(1), v(2)])
    case 0x7c: return push(['dsitem', 1, v(0), v(1), v(2)])
    case 0x7d: return push(['dsitem', 2, v(0), v(1), v(2)])
    case 0x7e: return push(['dsitem', 3, v(0), v(1), v(2)])
    case 0x7f: return push(['dsistm', v(0), v(1)])
    case 0x80: return push(['dspocket', v(0), v(1)])
    case 0x2fe: return push(['dscount', v(0), v(1)])
    case 0x32e: return push(['dsheld', v(0), v(1)])
    case 0x2a6: return push(['dsprize', ...arg(0), v(1), v(2), ...data().prizes.flat()]) // lot du comptoir : objet et prix
    case 0x2a7: return push(['setvar', v(1), 0]) // plaques : aucune n'est suivie à part
    case 0x22: return push(['dsflagvar', v(0)])
    case 0x147: {
      const list = data().mart.flatMap((m) => [m.item, m.badges])
      return push(['dsmart', ...list])
    }
    case 0x148: return push(['dsmartsp', v(0), ...data().specialties.flatMap((s) => [s.length, ...s])])
    case 0x40: case 0x44: return push(['dsgmenu', v(4), a[3], t.text(banks.menu, 0)])
    case 0x305: return push(['setvar', v(1), 0]) // forme d'un membre de l'équipe : aucune n'est suivie
    case 0x306: return push(['dsshow']) // liste qui garde la place du curseur
    case 0xcf: return banks.counterpart < 0 ? 'stop' : push(['dscounterpart', a[0], t.text(banks.counterpart, 0)])
    case 0xd0: return push(['dspartyspecies', a[0], t.text(banks.species, 0), ...arg(1)])
    case 0xd1: return name(banks.items, 1)
    case 0x33c: return name(banks.items, 1) // avec article : le nom seul
    case 0x33d: return name(banks.plurals, 1)
    case 0xd2: return name(banks.pockets, 1)
    case 0xd3: return push(['dstmname', a[0], t.text(banks.moves, 0), ...arg(1), ...data().tmMoves])
    case 0xd4: return name(banks.moves, 1)
    case 0x1cb: return push(['dspartymovename', a[0], t.text(banks.moves, 0), ...arg(1), ...arg(2)])
    case 0xd8: case 0x343: return name(banks.classes, 1)
    case 0xd9: return push(['dsnum', a[0], -1]) // classe d'après l'apparence : sans texte ici
    case 0x2f3: return name(banks.trainers, 1)
    case 0xda: return name(banks.species, 1)
    case 0xdb: case 0xdc: case 0xdd: case 0x341:
      return push(['dsstarter', a[0], t.text(banks.species, 0), sinnohVar(STARTER_VAR), c.cmd === 0xdb ? 0 : c.cmd === 0xdc ? 1 : 2])
    case 0xde: return push(['copyvar', v(0), sinnohVar(STARTER_VAR)])
    case 0xe2: {
      const place = data().placeOf(a[1])
      return place === null ? 'stop' : push(['dsstr', a[0], t.text(banks.places, 0), place, 0])
    }
    case 0x2fd: return name(banks.types, 1)
    case 0xd7: return name(banks.apps, 1)
    case 0x1fb: return isVar(0) || isVar(1) ? 'stop' : push(['message', t.text(a[0], a[1])])
    case 0x17c: return name(banks.natures, 1)
    case 0x280: return push(['dsnumber', a[0], v(1)])
    case 0x346: return push(['dsnum', a[0], a[1]])
    case 0x1f1: return push(['dsfossilcount', v(0), ...data().fossils.map((f) => f[0])])
    case 0x1f4: return push(['dsfossilspecies', v(0), ...arg(1), ...data().fossils.flat()])
    case 0x1f5: return push(['dsfossilfind', v(0), v(1), v(2), ...data().fossils.map((f) => f[0])])
  }
  if (PADDED.has(c.cmd)) return push(['dsnum', a[0], a[1]] as IrInstr)
  return null
}


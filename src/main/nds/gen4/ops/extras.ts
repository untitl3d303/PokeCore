// Commandes de Platine qui manquaient aux scripts : tout ce qui n'arrête plus un personnage au milieu de sa phrase.
// Les systèmes absents sont dans extrasNone. HeartGold a ses propres numéros : rien ici pour lui.
import type { IrInstr } from '../../../../shared/scriptIr'
import { ASK } from '../../../../shared/sinnohRun/extras'
import { SINNOH_SWARM } from '../../../../shared/sinnohRun/extras'
import { NONE_ANSWERS, NONE_NAMES } from './extrasNone'
import type { Translate } from './types'

const TEMP = 0x8fe3 // variable temporaire (non sauvegardée)

// Questions sur l'équipe ou le Dex : commande -> [question, rang de la réponse, rangs des données]
const QUESTIONS: Record<number, [number, number, ...number[]]> = {
  0x213: [ASK.natureSlot, 0, 1], 0x212: [ASK.nature, 0, 1], 0x278: [ASK.level, 0, 1], 0x233: [ASK.evTotal, 0, 1], 0x2ff: [ASK.hiddenPower, 1, 0],
  0x199: [ASK.outsider, 1, 0], 0x264: [ASK.combee, 0], 0x2cb: [ASK.repeated, 0, 1], 0x31c: [ASK.fateful, 0, 1], 0x120: [ASK.seen, 0], 0x121: [ASK.caught, 0],
  0x1e8: [ASK.localDone, 0], 0x1e9: [ASK.nationalDone, 0], 0x337: [ASK.hasSeen, 1, 0], 0x218: [ASK.randomSeen, 0]
}

export const translateExtras: Translate = (t) => {
  if (t.stdMsg) return null
  const { c, a, v, isVar, push, text } = t
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  const set = (rank: number, value: number): IrInstr => ['setvar', v(rank), value]
  const banks = (): NonNullable<ReturnType<typeof t.items>>['banks'] | undefined => t.items()?.banks
  const none = NONE_ANSWERS[c.cmd]
  if (none) return push(...none.map(([rank, value]) => set(rank, value)))
  const slot = NONE_NAMES[c.cmd]
  if (slot !== undefined) return op('dsnum', v(slot), -1)
  const q = QUESTIONS[c.cmd]
  if (q) {
    const [code, dest, ...data] = q
    return op('dsask', v(dest), code, ...data.map((r) => v(r)))
  }
  switch (c.cmd) {
    case 0x135: // attente de l’autre joueur
    case 0x150: return push(['delay', 60]) // fin de la communication : le message reste lisible
    case 0x347: { // nom de l'étage, dans la banque des menus
      const b = banks()
      return b ? op('dsfloor', a[0], a[1], text(b.menu, 0)) : null
    }
    case 0x344: { // classe de dresseur avec article : le nom seul
      const b = banks()
      return b ? op('dsstr', a[0], text(b.classes, 0), v(1), isVar(1) ? 1 : 0) : null
    }
    case 0xe2: { // nom d'un lieu donné par une variable (essaim) : la variable porte le numéro du nom
      const b = banks()
      return b && isVar(1) ? op('dsstr', a[0], text(b.places, 0), v(1), 1) : null
    }
    case 0x1fb: { // message d'une banque connue à l'exécution : seule la publicité de la télé y arrive
      const b = banks()
      return b && b.commercials >= 0 && isVar(1) ? op('dsfrombank', text(b.commercials, 0), v(1)) : null
    }
    case 0x235: { // émission de télé : rien d'enregistré, donc la publicité du Centre (première de la banque)
      if (a[0] === 0) return push(set(1, 0))
      if (a[0] === 4) return push(set(1, 0), set(2, 0))
      if (a[0] === 6) return push(set(1, 0))
      if (a[0] === 1 || a[0] === 3) return push(set(2, 0), set(3, 0))
      return a[0] === 5 ? push(set(3, 0)) : undefined
    }
    case 0x237: return a[0] === 0 ? push(set(2, 0), set(3, 0)) : undefined // interview : jamais proposée
    case 0x21d: { // groupes en ligne : aucun
      if (a[0] < 2) return push(set(2, 0))
      if (a[0] === 2 || a[0] === 3) return op('dsnum', v(2), -1)
      return a[0] === 4 ? push(set(1, 1)) : undefined
    }
    case 0x243: return op('dsword', v(1), v(2))
    case 0x244: return op('dsword', v(1), v(2), v(3))
    case 0x245: return op('dsbufword', v(0), v(1))
    case 0x248: return op('dsask', v(0), ASK.type1, v(2)), op('dsask', v(1), ASK.type2, v(2))
    case 0x1c3: return op('dssizemon', v(0), v(1), v(2))
    case 0x1c4: return op('dssizerec', v(0), v(1), v(2))
    case 0x1c1: return op('dssizecmp', v(0), v(1))
    case 0x1c2: return op('dssizekeep', v(0))
    case 0x1c5: return op('dssizekeep', -1)
    case 0x26d: return push(['message', text(t.bank, a[0])])
    case 0x219: return op('dspress', 1, v(0))
    case 0x21a: return op('dspress', 0, v(0))
    case 0xe3: return op('dsswarm', v(0), v(1))
    case 0x21f: return op('dshasreminder', v(0), v(1))
    case 0x277: return op('dsdaylevel', v(0))
    case 0x128: return op('dshoney', t.zone, v(0))
    case 0x127: return op('dshoneyput', t.zone)
    case 0x129: return op('dshoneyfight', t.zone)
    case 0x12d: return op('dssave', v(0))
    case 0x21b: return push(['setflag', SINNOH_SWARM])
    case 0x31a: return op('dsask', TEMP, ASK.markSeen, v(0))
    case 0xab: return op('dspc')
    case 0x327: return op('dsshow')
    case 0x318: return op('dswild', v(0), v(1), 1) // rencontre d'évènement : le monstre du scénario
    case 0x27: return isVar(1) ? op('dssub', v(0), v(1)) : null
    case 0x29d: return isVar(0) ? op('dsentryvar', v(0), v(1), text(t.bank, 0)) : null
  }
  return null
}

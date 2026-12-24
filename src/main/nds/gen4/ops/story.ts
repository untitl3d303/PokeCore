// Commandes d'histoire propres à un lieu : commandes DS -> instructions du moteur.
import type { IrInstr } from '../../../../shared/scriptIr'
import { DS_SYS, STARTER_VAR } from '../../../../shared/sinnohRun/story'
import { translateScenes } from './scenes'
import type { Translate, TranslateCtx } from './types'

// Effets de scène sans suite ici : décor du Monde Distorsion, animations, caméra, télé, records...
const SKIPPED = new Set([
  0x133, 0x18c, 0x1b2, 0x1d2, 0x1d5, 0x1e5, 0x25a, 0x25c, 0x25f, 0x270, 0x29f, 0x2b5, 0x2f2, 0x2fb,
  0x123, 0x164, 0x1cc, 0x1cd, 0x22a, 0x231, 0x232, 0x333, 0x334, 0x335, 0x196, 0x197, 0x1b5, 0x2ec, 0x2ed, 0x22b, 0x22c, 0x285, 0x310, 0x311, 0x312, 0x31a, 0x31f, 0x320, 0x321, 0x322, 0x328, 0x32d, 0x32e, 0x331, 0x332
])
// Commande -> quelle réponse de la partie (DS_SYS)
const CHECKS: Record<number, number> = { 0x157: DS_SYS.dex, 0x159: DS_SYS.shoes, 0x132: DS_SYS.poketch, 0x166: DS_SYS.clear, 0x28f: DS_SYS.clear }
const GIVES: Record<number, number> = { 0x158: DS_SYS.dex, 0x15a: DS_SYS.shoes, 0x131: DS_SYS.poketch }

// Commande -> instruction : les nombres disent quels arguments passer (rang dans la commande DS)
const SERVICES: Record<number, [string, ...number[]]> = {
  0x191: ['dspickmon'], 0x2a5: ['dspickmon'], 0x193: ['dspicked', 0], 0x19b: ['dsalive', 0, 1],
  0x1b9: ['dsfriend', 0, 1], 0x1ba: ['dsbefriend', 0, 1], 0x1c8: ['dsmovecount', 0, 1], 0x1ca: ['dsmoveat', 0, 1, 2], 0x99: ['dshasmove', 0, 1, 2],
  0x1c6: ['dspickmove', 0], 0x1c7: ['dspickedmove', 0], 0x1c9: ['dsforget', 0, 1],
  0x221: ['dsremind', 0], 0x223: ['dsreminded', 0],
  0x227: ['dstradeinfo', 0], 0x228: ['dstradewant', 0], 0x229: ['dstrade', 0],
  // maîtres en tessons et maîtres d'une seule attaque
  0x2e5: ['dstutorcan', 0, 1, 2], 0x2e6: ['dstutorpick', 0, 1, 2], 0x2ea: ['dstutorafford', 0, 1], 0x2eb: ['dstutorpay', 0],
  0x2e7: ['dstutorforget', 0], 0x2e8: ['dstutorslot', 0], 0x2e9: ['dssetmove', 0, 1, 2], 0x224: ['dsteach', 0, 1], 0x225: ['dsreminded', 0],
  // pension
  0x16d: ['dsdaynames'], 0x16e: ['dsdaystate', 0], 0x1be: ['dsdaycompat', 0], 0x1a8: ['dsdayreject'], 0x1a9: ['dsdayegg'], 0x1bf: ['dsdayhasegg', 0],
  0x290: ['dspickmon'], 0x291: ['dsdayresult', 0, 1], 0x1b0: ['dsdaystore', 0], 0x1af: ['dsdayname', 0, 1, 2],
  0x1aa: ['dsdayprice', 0, 1], 0x1ae: ['dsdaylevels', 0, 1], 0x1a4: ['dsdaytake', 0, 1], 0x1bc: ['dsdaymenu', 0, 1, 2, 3], 0x19c: ['dsboxmons', 0],
  0x202: ['dssafari', 0]
}
// pas tenu ici : la réponse est toujours 0 (rubans, Zarbi vus, fantôme, jardin, météo, étages)
const ZERO: Record<number, number> = { 0x1ed: 0, 0x22f: 0, 0x230: 0, 0x284: 0, 0x292: 0, 0x315: 0, 0x31b: 0, 0x1d6: 0 }
// réponse dans le deuxième argument : pas de forme à remettre
const ZERO2 = new Set([0x31e])

export const translateStory: Translate = (ctx: TranslateCtx) => {
  const { c, a, v, isVar, push, text, items } = ctx
  const op = (name: string, ...args: number[]): undefined => push([name, ...args] as IrInstr)
  // applications de la montre (Platine seulement : HeartGold n'a pas ces commandes)
  if (!ctx.stdMsg && c.cmd === 0x133) return op('dsappgive', v(0))
  if (!ctx.stdMsg && c.cmd === 0x134) return op('dsapphas', v(0), v(1))
  if (SKIPPED.has(c.cmd)) return undefined
  const service = SERVICES[c.cmd]
  if (service) return op(service[0], ...service.slice(1).map((i) => v(i as number)))
  if (ZERO[c.cmd] !== undefined) return push(['setvar', v(ZERO[c.cmd]), 0])
  if (ZERO2.has(c.cmd)) return push(['setvar', v(1), 0])
  if (CHECKS[c.cmd] !== undefined) return op('dscheck', CHECKS[c.cmd], v(0))
  if (GIVES[c.cmd] !== undefined) return op('dssys', GIVES[c.cmd])
  switch (c.cmd) {
    // étages au-dessus (ascenseurs à deux niveaux : sans ça, le phare de Rivamar ne monte jamais)
    case 0x11c: return push(['dsfloorsabove', v(0)])
    case 0x23d: { // traversée en bateau (sens, sortie, carte, x, z) : la scène n'est pas jouée, on arrive à quai
      const to = [a[2], 0, a[3], a[4], 1]
      return translateScenes({ ...ctx, c: { ...c, cmd: 0xbe, args: to }, a: to, v: (i) => to[i], isVar: () => false })
    }
    case 0x226: return op('dstradeinit', a[0])
    case 0x2f5: return op('dsnumber', a[0], v(1))
    case 0x33d: { // nom d'objet au pluriel
      const bank = items()?.banks.plurals
      return bank === undefined ? null : op('dsstr', a[0], text(bank, 0), v(1), isVar(1) ? 1 : 0)
    }
    case 0x26: return isVar(1) ? op('dsadd', v(0), v(1)) : null
    case 0x96: return op('dsgive', v(0), v(1), v(2), v(3))
    case 0x97: return op('dsegg', v(0))
    case 0xb0: return op('dsclear') // partie finie : Panthéon et générique
    case 0x342: return op('dsstartername', a[0], 2) // « le » + départ du partenaire
    case 0xb4: return op('dschoose', STARTER_VAR)
    case 0xb5: return undefined // le choix est déjà gardé par dschoose
    case 0xbb: return op('dsnickname', v(0), v(1))
    case 0xee: return op('dstwoalive', v(0))
    case 0x11e: return op('dsdexseen', v(0))
    case 0x125: return op('dsfirstbattle', v(0))
    case 0x126: return op('dsdemo') // le compagnon montre comment attraper
    case 0x198: return op('dsmonspecies', v(0), v(1))
    case 0x20d: return push(['setvar', v(1), 1]) // attente d'une animation : finie
    case 0x22d: return a[0] === 2 ? (ctx.stdMsg ? push(['setvar', v(1), 0]) : op('dsnatdex', v(1))) : undefined // Dex national : après la Ligue
    case 0x246: return push(['setvar', v(0), 12]) // version Platine
    case 0x1c0: return op('dshasspecies', v(0), v(1))
    case 0x262: return op('dshasspecies', v(1), v(0))
    case 0x234: return op('dsweekday', v(0))
    case 0x238: return push(['setvar', v(1), 0]) // pas d’interview télé
    case 0x247: return op('dsfirstmon', v(0))
    case 0x252: return push(['setvar', v(0), 500]) // cases libres au PC
    case 0x268: return op('dshour', v(0))
    case 0x32b: return ctx.stdMsg ? push(['setvar', v(0), 0]) : op('dsevent', v(0)) // Regigigas d'évènement : remplacé par la Ligue
    case 0x27e: return push(['setvar', v(0), 0])
    case 0x28b: return ctx.stdMsg ? push(['setvar', v(1), 0]) : op('dsevent', v(1)) // évènement distribué : après la Ligue
    case 0x2bc: return op('dsnotcaught', v(0))
    case 0x2a0: return op('dstag', v(0), v(1), v(2))
    case 0x319: return op('dswild', v(0), v(1), 1)
  }
  return null
}

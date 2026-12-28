// Numéros de Johto dans les scripts : question « numéro enregistré ? », revanche demandée, et ce qu'un dresseur de
// route propose quand on lui parle (échange de numéros, revanche, cadeau).
import { GEAR_FLAG, phoneFlag } from '../johtoGear'
import { beatenFlag, giftFlag, giftVar, rematchTrainer, seekFlag } from '../johtoCall'
import { SINNOH_TRAINER } from '../sinnohFlags'
import { itemFromDs } from '../sinnohItems'
import { tr } from '../lang/tr'
import type { DsContext } from '../sinnohOps'
import type { SinnohOp, SinnohOpResult } from './types'

/** 1 = le script du dresseur n'a plus rien à dire. */
export const CALL_DONE_VAR = 0x8fe3
const REGISTER_FANFARE = 1206 // supposé
const ALWAYS = 2 // Maman et le Prof. Orme : donnés avec l'appareil

const has = (c: DsContext, contact: number): boolean => contact < ALWAYS || c.flags.has(phoneFlag(contact))

async function say(c: DsContext, ptr: number): Promise<void> {
  const text = ptr ? c.textAt(ptr) : ''
  if (text) await c.show(text)
}

// objet promis (numéro DS) ; false = Sac plein, il le garde
async function give(c: DsContext, item: number, names: number): Promise<boolean> {
  const id = itemFromDs(item)
  if (!id) return true
  if ((await c.host.story?.('additem', [id, 1])) === 0) {
    await c.show(tr('Ton Sac est plein.', 'Your Bag is full.'))
    return false
  }
  const name = names ? c.textAt(names + item) : ''
  if (name) await c.show(tr(`Objet reçu : ${name}.`, `Received: ${name}.`))
  return true
}

interface Trainer {
  contact: number
  mode: number // 0 : on lui parle ; 1 : il vient de perdre
  ask: number
  yes: number
  no: number
  gift: number
  intro: number // avant la revanche
  saved: number // « numéro enregistré »
  items: number // début de la banque des noms d'objets
  item: number // baie de son répertoire (numéro DS), 0 = aucune
  row: number[]
}

const read = (a: number[]): Trainer => {
  const [contact, mode, ask, yes, no, gift, intro, saved, items, item, ...row] = a
  return { contact, mode, ask, yes, no, gift, intro, saved, items, item, row }
}

async function talk(c: DsContext, t: Trainer): Promise<SinnohOpResult> {
  c.vars[CALL_DONE_VAR] = 0
  const done = (): true => {
    c.vars[CALL_DONE_VAR] = 1
    return true
  }
  const id = t.contact
  if (t.mode === 0 && has(c, id)) {
    const rematch = c.flags.has(seekFlag(id)) ? rematchTrainer(t.row, (f) => c.flags.has(f)) : 0
    if (rematch) {
      await say(c, t.intro)
      c.decision()
      const won = c.host.trainerBattle ? await c.host.trainerBattle(SINNOH_TRAINER + rematch) : true
      if (!won) return 'end'
      c.flags.add(beatenFlag(rematch))
      c.flags.delete(seekFlag(id))
      // après la revanche, il offre la baie de son répertoire (une des dix si c'est la première)
      if (t.item) await give(c, t.item === 149 ? 149 + Math.floor(Math.random() * 10) : t.item, t.items)
      return done()
    }
    if (c.flags.has(giftFlag(id))) {
      await say(c, t.gift)
      if (await give(c, c.vars[giftVar(id)] ?? 0, t.items)) {
        c.flags.delete(giftFlag(id))
        delete c.vars[giftVar(id)]
      }
      return done()
    }
    return true
  }
  if (has(c, id) || !c.flags.has(GEAR_FLAG) || !t.ask) return true
  await say(c, t.ask)
  c.decision()
  if (await c.host.yesNo()) {
    c.host.sound?.('fanfare', REGISTER_FANFARE)
    await say(c, t.saved)
    c.flags.add(phoneFlag(id))
    await say(c, t.yes)
  } else await say(c, t.no)
  return done()
}

export const johtoCallOp: SinnohOp = async (op, a, c) => {
  switch (op) {
    case 'jocallhas': c.vars[a[0]] = has(c, a[1]) ? 1 : 0; return true
    case 'jocallrematch': c.vars[a[0]] = c.flags.has(seekFlag(a[1])) ? rematchTrainer(a.slice(2), (f) => c.flags.has(f)) : 0; return true
    case 'jocallend': c.flags.delete(seekFlag(a[0])); return true
    case 'jophonetrainer': return talk(c, read(a))
  }
  return null
}

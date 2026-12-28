// Dresseur de route du répertoire : ce que son script commun ajoute (numéro proposé, revanche, cadeau).
import type { IrInstr } from '../../../shared/scriptIr'
import { CALL_DONE_VAR } from '../../../shared/sinnohRun/johtoCallOps'
import type { NdsRom } from '../ndsRom'
import { hgssCallBook } from './hgssCallBook'

const LEADER = 12
const FRIEND = 11
const STD_BANK = 40 // banque des textes communs : « numéro enregistré » (supposé)
const STD_SAVED = 101
const REMATCH_INTRO = 17 // sorte de phrase de dresseur (supposé)

export interface CallTexts {
  text: (bank: number, i: number) => number
  trainer: (trainer: number, type: number) => number | null
  items: number | undefined // banque des noms d'objets
}

/** Instructions à placer avant la phrase d'après (`talk`) et après la victoire (`won`) ; null = pas au répertoire. */
export function callTrainer(rom: NdsRom, trainer: number, t: CallTexts, end: number): { talk: IrInstr[]; won: IrInstr[] } | null {
  const book = hgssCallBook(rom)
  const id = book?.contacts.findIndex((c) => c.trainer === trainer && c.type !== LEADER && c.type !== FRIEND) ?? -1
  if (!book || trainer <= 0 || id < 0) return null
  const contact = book.contacts[id]
  const lines = book.data.lines(contact.bank).length
  const line = (i: number): number => (i < lines ? t.text(contact.bank, i) : 0)
  const args = (mode: number): number[] => [
    id, mode, line(1), line(2), line(3), line(5),
    t.trainer(trainer, REMATCH_INTRO) ?? 0, t.text(STD_BANK, STD_SAVED), t.items === undefined ? 0 : t.text(t.items, 0),
    contact.gift, ...(book.rematches.get(trainer) ?? [])
  ]
  return {
    talk: [['jophonetrainer', ...args(0)] as IrInstr, ['compare_var_to_value', CALL_DONE_VAR, 1], ['goto_if', 1, end]],
    won: [['jophonetrainer', ...args(1)] as IrInstr]
  }
}

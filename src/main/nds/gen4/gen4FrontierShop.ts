// Service d'Échange de Platine : objets et prix en points de combat (PCo), et ses phrases, lus dans la ROM par leur
// forme. HeartGold n'en a pas besoin : son guichet est un script avec ses propres listes et prix.
import { itemFromDs } from '../../../shared/sinnohItems'
import { readArm9 } from '../ndsIcons'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'

export interface DsFrontierShop {
  /** Listes des deux guichets, dans l'ordre de la commande du script : 0 = les CT, 1 = les autres objets. */
  lists: [number[], number[]]
  prices: Map<number, number> // objet (Sac) -> PCo
  refused: string
}

const FIRST_TM = 328
const LAST_TM = 419
const isTm = (n: number): boolean => n >= FIRST_TM && n <= LAST_TM

// Table (objet, prix) : la plus longue suite de paires d'objets différents, avec des CT, des prix de 1 à 99.
function priceTable(code: Buffer): Map<number, number> {
  let best = new Map<number, number>()
  for (let phase = 0; phase < 4; phase += 2) {
    let run = new Map<number, number>()
    for (let o = phase; o + 4 <= code.length; o += 4) {
      const item = code.readUInt16LE(o)
      const price = code.readUInt16LE(o + 2)
      if (item > 0 && item < 540 && price > 0 && price < 100 && !run.has(item)) {
        run.set(item, price)
        if (run.size > best.size && [...run.keys()].filter(isTm).length >= 10) best = run
      } else run = new Map()
    }
  }
  return new Map(best)
}

// Une liste de boutique : des objets de la table, puis 0xFFFF.
function shopLists(code: Buffer, prices: Map<number, number>): number[][] {
  const out: number[][] = []
  let run: number[] = []
  for (let o = 0; o + 2 <= code.length; o += 2) {
    const n = code.readUInt16LE(o)
    if (n === 0xffff && run.length >= 8) out.push(run)
    run = prices.has(n) && !run.includes(n) ? [...run, n] : []
  }
  return out
}

const cache = new WeakMap<NdsRom, DsFrontierShop>()

export function readDsFrontierShop(rom: NdsRom): DsFrontierShop {
  let got = cache.get(rom)
  if (got) return got
  const code = readArm9(rom)
  const prices = priceTable(code)
  const lists = shopLists(code, prices)
  const tm = lists.filter((l) => l.every(isTm))
  const rest = lists.filter((l) => !l.some(isTm) && tm.length === 1 && l.length + tm[0].length === prices.size)
  if (tm.length !== 1 || rest.length !== 1) throw new Error("Zone de Combat : listes du Service d'Échange introuvables")
  // banque de la boutique : la seule qui a à la fois une somme en argent et une somme en PCo
  const w = dsWord(rom)
  const points = w('PCo', 'BP')
  const unit = (s: string, u: string): boolean => new RegExp(w(`^\\{13\\d:[^}]*\\} ${u}$`, u === '₽' ? '^₽\\{13\\d:[^}]*\\}$' : `^\\{13\\d:[^}]*\\} ${u}$`)).test(s)
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text).filter((b) => b.some((s) => unit(s, '₽')) && b.some((s) => unit(s, points)))
  if (banks.length !== 1) throw new Error("Zone de Combat : textes du Service d'Échange introuvables")
  const k = banks[0].findIndex((s) => unit(s, points))
  got = {
    lists: [tm[0].map(itemFromDs), rest[0].map(itemFromDs)],
    prices: new Map([...prices].map(([item, p]) => [itemFromDs(item), p])),
    refused: banks[0][k + 5]
  }
  cache.set(rom, got)
  return got
}

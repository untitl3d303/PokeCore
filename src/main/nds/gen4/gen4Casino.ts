// Tables de Platine retrouvées par leur forme : lots du comptoir de Voilaroc et objets cachés qui repoussent.
import { DS_ITEM_COUNT, itemFromDs } from '../../../shared/sinnohItems'
import type { Gen4Items } from './gen4Items'

const PRIZES = 19
const PRIZE_TMS = 10 // au moins ce nombre de CT dans la liste
const isTm = (n: number): boolean => n >= 328 && n < 420

/** 19 couples (objet, prix) à la file, prix ronds et croissants, surtout des CT. Vide si introuvable. */
export function findPrizes(a: Buffer): [item: number, price: number][] {
  for (let o = 0; o + PRIZES * 4 <= a.length; o += 2) {
    const out: [number, number][] = []
    for (let i = 0, last = 500; i < PRIZES; i++) {
      const item = a.readUInt16LE(o + i * 4)
      const price = a.readUInt16LE(o + i * 4 + 2)
      if (!item || item >= DS_ITEM_COUNT || price < last || price > 50000 || price % 500) break
      out.push([item, (last = price)])
    }
    if (out.length === PRIZES && out.filter(([i]) => isTm(i)).length >= PRIZE_TMS) return out
  }
  return []
}

const STAR_PIECE = 91
const HONEY = 94

/** Rangs des objets cachés remis chaque jour : Île de Fer (couples carte, rang) et Pré Floraville (rangs seuls). */
export function findDailyHidden(a: Buffer, hidden: Gen4Items['hidden']): number[][] {
  const gives = (n: number, ds: number): boolean => hidden.get(n)?.item === itemFromDs(ds)
  const find = (count: number, size: number, ds: number): number[] => {
    for (let o = 0; o + count * size <= a.length; o += 2) {
      const out: number[] = []
      for (let i = 0; i < count; i++) {
        const at = o + i * size
        const n = a.readUInt16LE(at + size - 2)
        if ((size === 4 && !a.readUInt16LE(at)) || out.includes(n) || !gives(n, ds)) break
        out.push(n)
      }
      if (out.length === count) return out
    }
    return []
  }
  return [find(4, 4, STAR_PIECE), find(6, 2, HONEY)].filter((l) => l.length)
}

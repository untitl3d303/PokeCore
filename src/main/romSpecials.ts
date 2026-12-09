// Specials de la ROM exécutés tels quels par l'émulateur Thumb (fonctions sans écran : tirages au hasard, calculs).
// Ex. 347 = SetVermilionTrashCans (Arène de Carmin) : tire la poubelle du 1er bouton et sa voisine (2e bouton)
// dans les variables 0x8004 / 0x8005 ; le script les recopie dans 0x4000 / 0x4001.
import { readFile } from 'fs/promises'
import { Cpu, Memory } from '@shared/thumb'
import { createReader, type Reader } from './gbaMaps'
import { romPathOf } from './romStore'

import { OAK_RATING_SPECIAL, ROM_SPECIALS } from '@shared/daycare'
import { decode } from './gbaText'

const BASE = 0x08000000
const isRom = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length

// Table gSpecials : la commande `special` charge son début et sa fin (deux mots voisins du pool de constantes) ;
// toutes les entrées entre les deux sont des fonctions Thumb (adresse impaire dans la ROM).
const tables = new WeakMap<Reader, { start: number; count: number } | null>()
export function findSpecialTable(r: Reader): { start: number; count: number } | null {
  if (!tables.has(r)) tables.set(r, scanSpecialTable(r))
  return tables.get(r) ?? null
}
function scanSpecialTable(r: Reader): { start: number; count: number } | null {
  for (let o = 0; o + 16 <= r.rom.length; o += 4) {
    const a = r.u32(o)
    if (!isRom(r, a) || a & 3) continue
    const b = r.u32(o + 4)
    const n = (b - a) / 4
    if (!isRom(r, b) || !Number.isInteger(n) || n < 300 || n > 700) continue
    const start = a - BASE
    let ok = true
    for (let i = 0; i < n && ok; i++) {
      const f = r.u32(start + i * 4)
      ok = (f & 1) === 1 && isRom(r, f)
    }
    if (ok) return { start, count: n }
  }
  return null
}

// Cible du premier BL d'une fonction (Random, pour les specials de tirage).
function firstBl(r: Reader, f: number): number | null {
  for (let o = f; o < f + 0x40; o += 2) {
    const h = r.u16(o)
    const l = r.u16(o + 2)
    if ((h & 0xf800) === 0xf000 && (l & 0xf800) === 0xf800) {
      const hi = ((h & 0x7ff) << 21) >> 9
      return BASE + o + 4 + hi + ((l & 0x7ff) << 1)
    }
  }
  return null
}

// Adresse de gSpecialVar_0x8004 : le plus petit mot EWRAM du pool de la fonction suivi de son voisin +2 (0x8005).
function specialVarAddr(r: Reader, f: number): number | null {
  const lits = new Set<number>()
  for (let o = f & ~3; o < f + 0x80; o += 4) {
    const w = r.u32(o)
    if (w >>> 24 === 2 && !(w & 1)) lits.add(w)
  }
  const pairs = [...lits].filter((w) => lits.has(w + 2)).sort((x, y) => x - y)
  return pairs[0] ?? null
}

// Exécute le special `id` ; renvoie les variables 0x8004/0x8005 qu'il a posées. rand : générateur 16 bits.
export function runRomSpecial(r: Reader, id: number, rand: () => number = () => Math.floor(Math.random() * 0x10000)): Record<number, number> | null {
  const table = findSpecialTable(r)
  if (!table || id >= table.count) return null
  const f = (r.u32(table.start + id * 4) & ~1) - BASE
  const random = firstBl(r, f)
  const vars = specialVarAddr(r, f)
  if (random === null || vars === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  cpu.hook = (addr, c) => {
    if (addr !== random) return false
    c.r[0] = rand() & 0xffff
    return true
  }
  cpu.call(f + BASE + 1, [], 20000)
  return { 0x8004: mem.r16(vars), 0x8005: mem.r16(vars + 2) }
}

let cached: { path: string; reader: Reader } | null = null
export async function romSpecial(id: number): Promise<Record<number, number> | null> {
  if (!ROM_SPECIALS.includes(id)) return null
  const path = await romPathOf('kanto')
  if (!path) return null
  if (cached?.path !== path) cached = { path, reader: createReader(await readFile(path)) }
  try {
    return runRomSpecial(cached.reader, id)
  } catch {
    return null
  }
}

// Special 213 GetProfOaksRatingMessage (évaluation du dex par le Prof. Chen) : la fonction appelle d'abord le
// sélecteur de texte (1er BL) avec 0x8004 = nombre de monstre pris, puis ShowFieldMessage. On exécute ce sélecteur
// dans l'émulateur : il rend le pointeur du texte et écrit VAR_RESULT (1 = dex complet -> fanfare 259).
// Ses deux appels : espèce -> n° national (identité pour Mew) puis « Mew pris ? » (cas 150 pris).
export function runOakRating(r: Reader, id: number, caught: number, mewCaught: boolean): { text: string; result: number } | null {
  const table = findSpecialTable(r)
  if (!table || id >= table.count) return null
  const f = (r.u32(table.start + id * 4) & ~1) - BASE
  const sel = firstBl(r, f)
  if (sel === null) return null
  const s = sel - BASE
  // VAR_RESULT : le 1er `ldr rX, =EWRAM` du sélecteur (remis à 0 en entrée)
  let resultAddr: number | null = null
  for (let o = s; o < s + 0x20 && resultAddr === null; o += 2) {
    const h = r.u16(o)
    if ((h & 0xf800) !== 0x4800) continue
    const w = r.u32(((o + 4) & ~3) + (h & 0xff) * 4)
    if (w >>> 24 === 2) resultAddr = w
  }
  if (resultAddr === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  let calls = 0
  cpu.hook = (addr, c) => {
    if (addr === sel) return false
    c.r[0] = calls++ === 0 ? c.r[0] : mewCaught ? 1 : 0
    return true
  }
  const ptr = cpu.call(sel + 1, [caught & 0xffff], 5000) >>> 0
  if (!isRom(r, ptr)) return null
  const text = decode(r, ptr - BASE)
  return text ? { text, result: mem.r16(resultAddr) } : null
}

export async function oakRating(caught: number, mewCaught: boolean): Promise<{ text: string; result: number } | null> {
  const path = await romPathOf('kanto')
  if (!path) return null
  if (cached?.path !== path) cached = { path, reader: createReader(await readFile(path)) }
  try {
    return runOakRating(cached.reader, OAK_RATING_SPECIAL, caught, mewCaught)
  } catch {
    return null
  }
}

// Tente de combat de Vergazon (Émeraude, style Palais de combat) lue dans la ROM, rien en dur :
// - dresseurs (30 fiches de 52 octets) et monstres (16 octets) : tables rangées juste après celles de la tente de Poivressel
//   dans la ROM ; trouvées par leur structure (les 30 fiches valides, suivies de monstres valides que leurs listes désignent) ;
// - récompense : SetRandomVerdanturfTentPrize (fonction 6 de CallVerdanturfTentFunction) exécutée par l'émulateur ;
// - table des chances de groupe d'attaque par nature : 25 lignes de 4 octets croissantes deux à deux, les 4 natures
//   « sans goût » (Docile, Fonceur, Discret, Bizarre) identiques, et appelée par une constante de code.
import { EM_VERDANTURF_TENT } from '@shared/battleTent'
import type { PalaceData, PalaceTable } from '@shared/palace'
import type { TentMon, TentTrainer } from '@shared/battleTent'
import type { Reader } from './gbaMaps'
import { MON_SIZE, readMon, readTrainer, run, TRAINER_SIZE, tentFuncs } from './gbaBattleTent'

const BASE = 0x08000000
const NATURES = 25
const SAME_ROWS = [6, 14, 17, 24] // natures sans stat favorite : mêmes chances

function validRow(b: Uint8Array, o: number): boolean {
  // chances en pourcentage : attaque >= 10 %, défense >= 5 %, somme <= 100 %, pour PV hauts puis PV bas
  return b[o] >= 10 && b[o + 1] - b[o] >= 5 && b[o + 1] <= 100 && b[o + 2] >= 10 && b[o + 3] - b[o + 2] >= 5 && b[o + 3] <= 100
}

export function findPalaceTable(r: Reader): { at: number; table: PalaceTable } | null {
  const b = r.rom
  const hits: number[] = []
  for (let p = 0; p + NATURES * 4 <= b.length; p += 4) {
    if (!SAME_ROWS.every((n) => b[p + n * 4] === b[p + 24 * 4] && b[p + n * 4 + 1] === b[p + 24 * 4 + 1] && b[p + n * 4 + 2] === b[p + 24 * 4 + 2] && b[p + n * 4 + 3] === b[p + 24 * 4 + 3])) continue
    let ok = true
    for (let n = 0; n < NATURES && ok; n++) ok = validRow(b, p + n * 4)
    if (ok) hits.push(p)
  }
  for (const at of hits) {
    const ptr = (BASE + at) >>> 0
    for (let q = 0; q + 4 <= b.length; q += 4) {
      if ((b[q] | (b[q + 1] << 8) | (b[q + 2] << 16) | (b[q + 3] << 24)) >>> 0 !== ptr) continue
      return { at, table: Array.from({ length: NATURES }, (_, n) => [...b.subarray(at + n * 4, at + n * 4 + 4)]) }
    }
  }
  return null
}

export interface Ctx {
  from: number // fin des monstres de Poivressel
  held: number[]
  order: number[] | null
  ec: number | null
  trainerCount: number
}

// Les 30 fiches de dresseur suivies de leurs monstres, à partir de `from` : la table suivante des tentes dans la ROM.
export interface TentTables {
  trainers: TentTrainer[]
  mons: TentMon[]
  end: number // décalage de la fin des monstres
}

export function findTentTables(r: Reader, c: Ctx, from: number): TentTables | null {
  const end = Math.min(r.rom.length, from + 0x4000)
  for (let at = (from + 3) & ~3; at < end; at += 4) {
    const monsAt = at + c.trainerCount * TRAINER_SIZE
    if (!readTrainer(r, at, c.ec, c.order, 1000)) continue
    const trainers = Array.from({ length: c.trainerCount }, (_, i) => readTrainer(r, at + i * TRAINER_SIZE, c.ec, c.order, 1000))
    if (trainers.some((t) => !t)) continue
    const mons: TentMon[] = []
    for (let i = 0; i < 300; i++) {
      const m = readMon(r, monsAt + i * MON_SIZE, c.held, c.order)
      if (!m) break
      mons.push(m)
    }
    const good = trainers.every((t) => t!.mons.length > 0 && t!.mons.every((m) => m < mons.length))
    if (!good || mons.length < 20) continue
    return { trainers: trainers as TentTrainer[], mons, end: monsAt + mons.length * MON_SIZE }
  }
  return null
}

export function extractPalace(r: Reader, c: Ctx): { data: PalaceData; end: number } | null {
  const funcs = tentFuncs(r, EM_VERDANTURF_TENT, 8)
  const table = findPalaceTable(r)
  if (!funcs || !table) return null
  const found = findTentTables(r, c, c.from)
  if (!found) return null
  const prize = run(r, funcs[6], true).mem.halves.filter((h) => h.at >>> 24 === 2).pop()?.v ?? 0
  if (prize < 1 || prize > 376) return null
  return { data: { mons: found.mons, trainers: found.trainers, prize, table: table.table }, end: found.end }
}

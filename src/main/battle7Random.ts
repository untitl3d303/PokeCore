// Équipes au hasard équilibrées : espèces évoluées de force voisine, types variés, une Méga par équipe.
import type { Set7 } from '@shared/battle7Types'
import { allSpecies7, dex7, hasMega, type Species7 } from './battle7Data'
import { DEFAULT_LEVEL7, readySet } from './battle7Team'

/** Hasard à graine (mulberry32), de 0 inclus à 1 exclu. */
export function rng7(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const bst = (s: Species7): number => Object.values(s.baseStats).reduce((a, b) => a + b, 0)

let pools: { plain: Species7[]; mega: Species7[] } | null = null
function poolsOf(): { plain: Species7[]; mega: Species7[] } {
  if (pools) return pools
  // formes de base et régionales, plus évoluables en 7e génération, sans les plus fortes légendaires
  const final = allSpecies7().filter((s) => (!s.forme || s.forme === 'Alola') && !(s.evos ?? []).some((e) => !dex7.species.get(e).isNonstandard))
  pools = {
    plain: final.filter((s) => bst(s) >= 450 && bst(s) <= 600 && s.id !== 'ditto'),
    mega: final.filter((s) => hasMega(s) && bst(s) <= 600)
  }
  return pools
}

export function randomTeam(seed: number, size = 6, level = DEFAULT_LEVEL7): Set7[] {
  const r = rng7(seed)
  const { plain, mega } = poolsOf()
  const out: Set7[] = []
  const nums = new Set<number>()
  const types: Record<string, number> = {}
  const add = (s: Species7, stone: boolean): void => {
    nums.add(s.num)
    for (const t of s.types) types[t] = (types[t] ?? 0) + 1
    out.push(readySet(s.id, level, stone)!)
  }
  add(mega[Math.floor(r() * mega.length)], true)
  const n = Math.max(1, Math.min(6, size))
  for (let tries = 0; out.length < n; tries++) {
    const s = plain[Math.floor(r() * plain.length)]
    if (!nums.has(s.num) && (tries > 200 || s.types.every((t) => (types[t] ?? 0) < 2))) add(s, false)
  }
  const at = Math.floor(r() * out.length) // la Méga n'est pas toujours en tête
  ;[out[0], out[at]] = [out[at], out[0]]
  return out
}

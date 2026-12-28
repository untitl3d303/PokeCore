// Service des scripts : jumelles du Grand Marais, juge de la Tour, évaluation du Dex.
import { Dex } from '@pkmn/dex'
import type { SaveData } from '@shared/mon'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import { lookoutView } from './nds/gen4/gen4Marsh'
import { isHgss } from './nds/hgss/hgssRom'
import { platinumRom } from './sinnohData'

// rang des statistiques sur DS, et celui de leur phrase (Attaque Spé. et Déf. Spé. avant Vitesse)
const STATS = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const
const PHRASE = [0, 1, 2, 5, 3, 4]

/** total x 10 000 + rang de la phrase x 100 + meilleure valeur ; égalités au hasard, comme la console. */
export function judgeStats(ivs: Record<string, number>, random: () => number = Math.random): number {
  const v = STATS.map((s) => ivs[s] ?? 0)
  let best = 0
  for (let i = 1; i < 6; i++) if (v[i] > v[best] || (v[i] === v[best] && random() < 0.5)) best = i
  return v.reduce((a, b) => a + b, 0) * 10000 + PHRASE[best] * 100 + v[best]
}

// Paliers des appréciations (supposé : lus dans la décompilation) et rang du message dans leur banque.
const SEEN = [15, 30, 45, 60, 80, 100, 120, 140, 160, 180, 200, 209]
const CAUGHT = [39, 59, 89, 119, 149, 189, 229, 269, 309, 349, 379, 409]
const CAUGHT_END = [449, 459, 469, 475, 481]
export const LOCAL_DONE_MSG = 4
/** Sinnoh : espèces vues -> message du Prof. Sorbier. */
export function localRating(seen: number): number {
  const at = SEEN.findIndex((n) => seen <= n)
  return at < 0 ? LOCAL_DONE_MSG : 6 + at
}
/** National : espèces prises -> message du Prof. Chen (deux phrases selon le sexe à 410 et à la fin). */
export function nationalRating(caught: number, girl: boolean): number {
  const at = CAUGHT.findIndex((n) => caught <= n)
  if (at >= 0) return 22 + at
  if (caught <= 429) return girl ? 35 : 34
  const end = CAUGHT_END.findIndex((n) => caught <= n)
  return end >= 0 ? 36 + end : girl ? 42 : 41
}

// hors du compte : monstres qu'on ne peut pas obtenir en jouant
const NOT_COUNTED = new Set([151, 249, 250, 251, 385, 386, 489, 490, 491, 492, 493])

async function localSeen(seen: number[]): Promise<number> {
  const rom = await platinumRom()
  if (!rom || isHgss(rom)) return 0
  const dex = rom.narc('poketool/pl_pokezukan.narc')[0]
  return new Set(seen.filter((n) => n > 0 && n * 2 + 1 < dex.length && dex.readUInt16LE(n * 2) > 0)).size
}

/** undefined = pas de ce module. */
export async function marshService(op: string, a: number[], save: SaveData, girl: boolean): Promise<number | undefined> {
  switch (op) {
    case 'marshview': { // zone x 10^9 + espèce x 10^6 + x x 1000 + y (0 : rien)
      const rom = await platinumRom()
      const view = rom ? lookoutView(rom, save.story.flags.includes(SINNOH_CLEAR)) : null
      return view ? view.zone * 1e9 + view.species * 1e6 + view.x * 1000 + view.y : 0
    }
    case 'marshjudge': {
      const mon = save.party[a[0]]
      return mon && mon.egg === undefined && Dex.species.get(mon.species).exists ? judgeStats(mon.ivs as unknown as Record<string, number>) : 0
    }
    case 'dexlocalseen': return localSeen(save.dex.seen)
    case 'dexrating': return a[0] ? nationalRating(new Set(save.dex.caught.filter((n) => n >= 1 && n <= 493 && !NOT_COUNTED.has(n))).size, girl) : localRating(await localSeen(save.dex.seen))
  }
  return undefined
}

// Adversaires importants : une Méga par combat, sur leur meilleur monstre qui en a une.
import { Dex } from '@pkmn/dex'
import type { Difficulty } from '@shared/difficulty'
import { foeMegaAllowed, foeMegaForced, isBossClass, megaKey, UNYS_BOSS_RANKS, type BOSS_CLASSES } from '@shared/mega'
import type { StoredMon } from '@shared/mon'
import { createWithMoves } from './dex'
import { LEGENDARY_MEGAS, megaRom, type MegaEntry } from './megaRom'
import { gen5ClassMusic } from './nds/gen5/gen5Trainers'
import { unysRom } from './unysData'

export type MegaGame = keyof typeof BOSS_CLASSES | 'unys'

export async function isBoss(game: MegaGame, cls: number): Promise<boolean> {
  if (game !== 'unys') return isBossClass(game, cls)
  const rom = await unysRom()
  return !!rom && UNYS_BOSS_RANKS.includes(gen5ClassMusic(rom).group.get(cls) ?? -1)
}

const dex = Dex.forGen(7)
const speciesByNum = (num: number): string => dex.species.all().find((s) => s.num === num && !s.forme)?.id ?? ''
const strength = (m: StoredMon): number => m.level * 1000 + Object.values(dex.species.get(m.species).baseStats).reduce((a, b) => a + b, 0)

/** le monstre tel qu'il part avec sa Méga : la gemme en main, ou Draco Ascension pour Rayquaza */
function armed(mon: StoredMon, entry: MegaEntry): StoredMon {
  if (entry.item) return { ...mon, heldItem: megaKey(entry.item) }
  if (mon.moves.includes('dragonascent')) return { ...mon, heldItem: undefined }
  const moves = [...mon.moves.slice(0, 3), 'dragonascent']
  return { ...mon, heldItem: undefined, moves, pp: undefined, ppUps: undefined }
}

export interface FoeMegaContext {
  difficulty: Difficulty
  badges: number
  /** départage les choix à égalité : le même dresseur prend toujours la même Méga */
  seed: number
}

/** `foes` avec sa Méga, ou tel quel. Appelé pour un dresseur important dont le combat la permet. */
export async function withFoeMega(foes: StoredMon[], ctx: FoeMegaContext, megas: MegaEntry[] | undefined = megaRom()?.megas): Promise<StoredMon[]> {
  if (!megas?.length || foes.length === 0 || !foeMegaAllowed(ctx.difficulty, ctx.badges)) return foes
  const forms = (m: StoredMon): MegaEntry[] => {
    const s = dex.species.get(m.species)
    return s.forme ? [] : megas.filter((e) => e.species === s.num)
  }
  const able = foes.filter((m) => forms(m).length > 0).sort((a, b) => strength(b) - strength(a))[0]
  if (able) {
    const list = forms(able)
    return foes.map((m) => (m === able ? armed(m, list[ctx.seed % list.length]) : m))
  }
  if (!foeMegaForced(ctx.difficulty)) return foes
  // personne n'en a : le plus faible cède sa place, au même niveau, à un monstre qui en a une (d'un type proche si possible)
  const out = [...foes].sort((a, b) => strength(a) - strength(b))[0]
  const types = dex.species.get(out.species).types
  const open = megas.filter((e) => e.item && !LEGENDARY_MEGAS.includes(e.species))
  const near = open.filter((e) => dex.species.get(speciesByNum(e.species)).types.some((t) => types.includes(t)))
  const pool = near.length ? near : open
  const entry = pool[ctx.seed % pool.length]
  const mon = await createWithMoves(speciesByNum(entry.species), out.level, { perfectIvs: ctx.difficulty === 'hardcore' ? 6 : 0 })
  return mon ? foes.map((m) => (m === out ? armed({ ...mon, uid: out.uid, shiny: false, ivs: out.ivs }, entry) : m)) : foes
}

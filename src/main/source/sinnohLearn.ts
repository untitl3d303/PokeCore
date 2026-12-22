// À Sinnoh, les attaques apprises (niveau, CT/CS, maîtres, oeuf) sont celles des tables de la ROM Platine,
// au format des apprentissages du simulateur. Avec la 5e génération au Random, la règle habituelle reste.
import { gameDex, playsGen, setNativeLearnsets, type Learnset } from '../gameData'
import type { NdsRom } from '../nds/ndsRom'
import { GEN4_FORMS, gen4EggMoves, gen4FormLearn, gen4LevelMoves, gen4TmCompat, gen4TutorCompat, type Gen4LevelMove } from '../nds/gen4/gen4LevelMoves'
import { platinumRom } from '../sinnohData'
import { isSinnoh } from '../sinnohPlay'

interface Tables {
  level: Gen4LevelMove[][]
  tm: number[][]
  tutor: number[][]
  egg: number[][]
}

const cache = new WeakMap<NdsRom, Tables>()
let ids: Map<number, string> | null = null

/** Numéro d'attaque de la DS -> identifiant du simulateur (le premier : « Puissance Cachée » a des variantes). */
export function dsMoveId(num: number): string | null {
  if (!ids) {
    ids = new Map()
    for (const m of gameDex.moves.all()) if (!ids.has(m.num)) ids.set(m.num, m.id)
  }
  return ids.get(num) ?? null
}

/** `form` : identifiant d'une forme qui a ses propres attaques (Deoxys, Motisma...) ; les attaques d'oeuf restent celles de l'espèce. */
export function platinumLearnset(rom: NdsRom, num: number, form = ''): Learnset {
  let t = cache.get(rom)
  if (!t) {
    t = { level: gen4LevelMoves(rom), tm: gen4TmCompat(rom), tutor: gen4TutorCompat(rom), egg: gen4EggMoves(rom) }
    cache.set(rom, t)
  }
  const out: Learnset = {}
  const add = (move: number, code: string): void => {
    const id = dsMoveId(move)
    if (id) (out[id] ??= []).push(code)
  }
  const entry = GEN4_FORMS[form]
  const own = entry ? gen4FormLearn(rom, entry) : { level: t.level[num] ?? [], tm: t.tm[num] ?? [], tutor: t.tutor[num] ?? [] }
  for (const l of own.level) add(l.move, `4L${l.level}`) // dans l'ordre de la ROM
  for (const m of own.tm) add(m, '4M')
  for (const m of own.tutor) add(m, '4T')
  for (const m of t.egg[num] ?? []) add(m, '4E')
  return out
}

export async function sinnohLearnset(species: string): Promise<Learnset | null> {
  if (!isSinnoh() || playsGen(5)) return null
  const sp = gameDex.species.get(species)
  if (!sp.exists || sp.num < 1 || sp.num > 493) return null
  const rom = await platinumRom()
  if (!rom) return null
  return platinumLearnset(rom, sp.num, sp.id)
}

setNativeLearnsets(sinnohLearnset)

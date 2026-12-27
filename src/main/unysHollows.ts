// Trouées Cachées : le tirage au fil des pas, ce que les scripts en demandent, et le contenu posé sur la carte.
// Tout est dans la partie du joueur (save.unysHollows) : tiré une fois, vidé après la prise ou le combat.
import type { MapData } from '@shared/maps'
import type { SaveData } from '@shared/mon'
import { HOLLOW, type UnysHollow, type UnysHollows } from '@shared/unysRunHollow'
import { gen5GrottoChances } from './nds/gen5/gen5Grottoes'
import { hollowActor, hollowContent, type HollowContent } from './nds/gen5/unysHollow'
import { unysActorSheet } from './nds/gen5/unysPeople'
import { unysLook } from '@shared/unysLooks'
import type { NdsRom } from './nds/ndsRom'
import { unysPedometer } from './unysChecks'

const EVERY = 256 // pas entre deux tirages (lu dans le code du jeu)
const CHANCE = 5 // chance sur cent qu'une Trouée vide se remplisse alors

type Rand = (n: number) => number
const rnd: Rand = (n) => Math.floor(Math.random() * n)

const hollows = (save: SaveData): UnysHollows => (save.unysHollows ??= { steps: 0, current: 0, full: {} })

/** Un tirage : le groupe, l'emplacement selon ses chances, puis le sexe. */
export function rollHollow(chances: number[], rand: Rand = rnd): UnysHollow {
  const group = rand(4)
  let roll = rand(100) + 1
  const slot = chances.findIndex((c) => (roll -= c) <= 0)
  return { slot: slot < 0 ? chances.length - 1 : slot, group, gender: rand(100) }
}

/** Tous les 256 pas, chaque Trouée vide a sa chance de se remplir. */
export function fillHollows(state: UnysHollows, chances: number[][], rand: Rand = rnd): void {
  chances.forEach((row, n) => {
    if (!state.full[n] && rand(100) < CHANCE) state.full[n] = rollHollow(row, rand)
  })
}

/** Un pas à Unys : Trouées, puis croisière et podomètre. La partie est alors à enregistrer. */
export async function unysWalk(save: SaveData, rom: () => Promise<NdsRom | null>, rand: Rand = rnd): Promise<boolean> {
  const state = hollows(save)
  state.steps += 1
  const open = state.steps % EVERY === 0 ? await rom() : null
  if (open) fillHollows(state, gen5GrottoChances(open), rand)
  unysPedometer(save)
  return true
}

const content = (rom: NdsRom, save: SaveData): HollowContent | null => {
  const { current, full } = hollows(save)
  return full[current] ? hollowContent(rom, current, full[current]) : null
}

/** Demandes des commandes 659 à 661 et 741. */
export async function unysHollowAsk([sub, ...v]: number[], save: SaveData, rom: () => Promise<NdsRom | null>, write: () => Promise<unknown>, rand: Rand = rnd): Promise<number> {
  const state = hollows(save)
  if (sub === HOLLOW.current) return state.current
  if (sub === HOLLOW.get) {
    const open = await rom()
    const held = open ? content(open, save) : null
    const [param] = v
    if (param === 7) return state.current
    if (!held) return 0
    if (held.kind !== 'mon') return (param === 4 && held.kind === 'item') || (param === 5 && held.kind === 'hidden') ? held.item : param === 6 && held.kind === 'hidden' ? 1 : 0
    // le niveau se tire à la demande, sous le maximum (sauf s'il vaut le minimum)
    return [held.species, held.min + (held.max > held.min ? rand(held.max - held.min) : 0), held.form, held.female ? 1 : 0][param] ?? 0
  }
  if (sub === HOLLOW.set) { // numéro, emplacement, groupe, « mâle seulement »
    const [n, slot, group, male] = v
    state.full[n] = { slot, group, gender: male === 1 ? 100 : 0 }
  } else if (sub === HOLLOW.enter) state.current = v[0]
  else delete state.full[state.current]
  await write()
  return 0
}

/** La carte de la Trouée avec ce qu'elle contient en ce moment. */
export function withHollow(rom: NdsRom, map: MapData, save: SaveData, entry: (script: number) => number): MapData {
  const got = hollowActor(rom, content(rom, save), entry)
  if (!got) return map
  const look = unysLook(got.model)
  const sheet = map.sprites[look] ?? unysActorSheet(rom, got.model)
  return { ...map, objects: [...map.objects, got.object], sprites: sheet ? { ...map.sprites, [look]: sheet } : map.sprites }
}

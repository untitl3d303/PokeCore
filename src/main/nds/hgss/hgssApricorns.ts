// Arbres à Noigrumes de HeartGold : couleur de chaque arbre lue dans le code principal (suite d'un octet par arbre,
// retrouvée par sa forme). Un arbre est un habitant d'apparence 262 ; sa première valeur est son numéro.
// `rom` = la vue rendue par asGen4.
import { APRICORN_COUNT, APRICORN_TREE_COUNT, APRICORN_TREE_SPRITE, apricornTreeFlag } from '../../../shared/johtoApricorns'
import type { SpriteSheet } from '../../../shared/maps'
import { SINNOH_LOOK } from '../../../shared/sinnohLooks'
import type { NdsRom } from '../ndsRom'
import type { Person } from '../gen4/gen4Events'
import { npcSheet } from '../gen4/sinnohSheets'

const TREE_SCRIPT = 2800

/** Suites d'exactement `APRICORN_TREE_COUNT` couleurs (1 à 7) qui les emploient toutes. */
export function findTreeColors(code: Buffer): number[][] {
  const found: number[][] = []
  let run = 0
  for (let i = 0; i <= code.length; i++) {
    if (i < code.length && code[i] >= 1 && code[i] <= APRICORN_COUNT) run++
    else {
      if (run === APRICORN_TREE_COUNT) {
        const list = [...code.subarray(i - run, i)]
        if (new Set(list).size === APRICORN_COUNT) found.push(list)
      }
      run = 0
    }
  }
  return found
}

const colors = new WeakMap<NdsRom, number[]>()

/** Couleur (1 à 7) de chacun des arbres. */
export function hgssTreeColors(rom: NdsRom): number[] {
  let list = colors.get(rom)
  if (list) return list
  const h = rom.read(0x20, 0x10)
  const found = findTreeColors(rom.read(h.readUInt32LE(0), h.readUInt32LE(12)))
  if (found.length !== 1) throw new Error(`couleurs des arbres : ${found.length} candidates au lieu d'une`)
  colors.set(rom, (list = found[0]))
  return list
}

export interface ApricornTree {
  tree: number
  graphicsId: number // arbre chargé de son fruit
  emptyId: number // arbre secoué
  flag: number // drapeau « caché » à donner à l'habitant : jamais posé, il porte numéro et couleur
  sprites: Record<number, SpriteSheet>
}

/** L'arbre que représente un habitant de zone ; null si ce n'en est pas un. */
export function hgssApricornTree(rom: NdsRom, p: Pick<Person, 'sprite' | 'script' | 'data'>): ApricornTree | null {
  if (p.sprite !== APRICORN_TREE_SPRITE || p.script !== TREE_SCRIPT) return null
  const tree = p.data[0]
  const color = hgssTreeColors(rom)[tree]
  if (!color) return null
  const full = npcSheet(rom, APRICORN_TREE_SPRITE + color)
  const empty = npcSheet(rom, APRICORN_TREE_SPRITE)
  if (!full || !empty) return null
  const graphicsId = SINNOH_LOOK + APRICORN_TREE_SPRITE + color
  const emptyId = SINNOH_LOOK + APRICORN_TREE_SPRITE
  return { tree, graphicsId, emptyId, flag: apricornTreeFlag(tree, color), sprites: { [graphicsId]: full, [emptyId]: empty } }
}

// Cris d'Ultra-Soleil, dans a/0/7/3 : 4368 séquences nommées (PVnnn, PVnnn_M01...) puis les ondes. Les ondes suivent
// l'ordre des noms (chaque nom une fois, sans les voix à part), avec dix ondes de plus après Pikachu. Vérifié en
// comparant avec les cris de Blanche 2 jusqu'au n° 648. De 650 à 721 les noms (PVXY7nn) portent un numéro de
// développement : la table espèce -> numéro est lue dans le code de {#Mon} X ou Y, s'il est là.
import type { Garc } from './garc'
import { decodeCwav, type Wave } from './cwav'

const SEQUENCES = 4368
const PIKACHU = 25
const PIKACHU_EXTRA = 10
const LAST_DEX_NAMED = 649
const XY_COUNT = 72
/** l'onde de ces espèces ne se retrouve pas à l'identique chez X : pas de cri plutôt qu'un faux */
export const XY_DOUBTFUL = [676, 713, 719, 720, 721]

/** la table des noms de X / Y : reconnue à 638..649 (le numéro lui-même) suivi de 72 numéros 7nn tous différents */
export function findXyNames(code: Buffer): number[] | null {
  for (let at = 24; at + XY_COUNT * 2 <= code.length; at += 2) {
    if (code.readUInt16LE(at - 2) !== LAST_DEX_NAMED || code.readUInt16LE(at - 24) !== 638) continue
    if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((i) => code.readUInt16LE(at - 2 - 2 * i) === LAST_DEX_NAMED - i)) continue
    const table = Array.from({ length: XY_COUNT }, (_, i) => code.readUInt16LE(at + 2 * i))
    if (table.every((n) => n > 700 && n < 800) && new Set(table).size === XY_COUNT) return table
  }
  return null
}

/** les noms des séquences, dans l'ordre de l'archive */
export function cryLabels(sounds: Garc): string[] {
  const names: string[] = []
  for (let i = 0; i < SEQUENCES; i++) {
    const b = sounds.get(i)
    const at = b.indexOf('LABL', 0, 'latin1')
    if (at < 0) continue
    const name = /(?:PV|SMF)[A-Za-z0-9_]+/.exec(b.toString('latin1', at + 4))
    if (name) names.push(name[0])
  }
  return names
}

/** les noms qui ont chacun leur onde, dans l'ordre des ondes */
export function cryOrder(labels: string[]): string[] {
  return [...new Set(labels.filter((n) => !/^SMF|_BT|KW|_0\d$/.test(n)))]
}

/** numéro de l'onde d'une espèce (forme comprise quand elle a son propre cri), null si inconnu */
export function cryWave(order: string[], species: number, form = 0, xy: number[] | null = null): number | null {
  if (!Number.isInteger(species) || species < 1) return null
  const made = species > LAST_DEX_NAMED ? xy?.[species - LAST_DEX_NAMED - 1] : undefined
  if (species > LAST_DEX_NAMED && (made === undefined || XY_DOUBTFUL.includes(species))) return null
  const name = made === undefined ? 'PV' + String(species).padStart(3, '0') : 'PVXY' + made
  let at = -1
  if (form > 0) for (const kind of ['_M0', '_F0']) if (at < 0) at = order.indexOf(name + kind + form)
  if (at < 0) at = order.indexOf(name)
  return at < 0 ? null : at + (species > PIKACHU ? PIKACHU_EXTRA : 0)
}

export function loadCry(sounds: Garc, order: string[], species: number, form = 0, xy: number[] | null = null): Wave | null {
  const wave = cryWave(order, species, form, xy)
  return wave === null || SEQUENCES + wave >= sounds.count ? null : decodeCwav(sounds.get(SEQUENCES + wave))
}

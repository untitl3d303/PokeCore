// Du combat du jeu à la scène 3D (calcul pur) : quel modèle à quelle place, quel événement donne quelle séquence
// d'Ultra-Soleil, quel terrain. Rien ici ne change le combat.
import type { BattleEvent, BattleMon } from '@shared/battle'
import type { Look } from '../../game3d/battle/assets'

/** places : 0 joueur, 1 adversaire, 2 et 3 leurs seconds en double (comme useBattlePlayback) */
export type Pos3d = 0 | 1 | 2 | 3
export const keyOf = (pos: number): string => `${pos & 1 ? 'p2' : 'p1'}:${pos >> 1}`

/** « numéro:forme » : le processus principal retrouve le modèle (battle7View.entryFor) */
export function lookOf(mon: Pick<BattleMon, 'dexNum' | 'shiny' | 'gender' | 'look'>): Look | null {
  if (!mon.dexNum) return null
  return { species: mon.look?.forme ?? `${mon.dexNum}:${mon.look?.form ?? 0}`, shiny: !!mon.shiny, gender: mon.look?.female || mon.gender === 'F' ? 'F' : '' }
}

export interface Spot3d {
  look: Look
  visible: boolean
  /** taille imposée (rappel, capture) : 1 = normale ; absente : apparitions et disparitions animées */
  scale?: number
  fx: string | null
  fxKey: number
  /** cri d'entrée en attente (useBattlePlayback) */
  entry?: { cry?: () => void }
}

export interface SpotsInput {
  mons: (BattleMon | null)[]
  shown: ({ hidden: boolean; fx: string | null; fxKey: number; entry?: { cry?: () => void } } | undefined)[]
  /** monstres pas encore sortis de leur Ball [joueur, adversaire] */
  hold: [boolean, boolean]
  foeGone: boolean
  /** place -> numéro du monstre parti (rappel de Sinnoh) */
  vanished: Record<number, number>
  /** taille de l'adversaire pendant une capture */
  capture: number | null
  /** taille pendant un rappel [joueur, adversaire], place 0 */
  recall: (number | null)[]
  /** forme prise (Morphing) par place, tant que le même monstre y est */
  forms: Partial<Record<number, { name: string; look: Look }>>
}

export function spotsOf(i: SpotsInput): Record<string, Spot3d | undefined> {
  const out: Record<string, Spot3d | undefined> = {}
  for (let pos = 0; pos < 4; pos++) {
    const mon = i.mons[pos]
    const own = mon && lookOf(mon)
    if (!mon || !own) continue
    const shown = i.shown[pos]
    const form = i.forms[pos]
    const scale = pos === 1 && i.capture !== null ? i.capture : pos < 2 ? (i.recall[pos] ?? undefined) : undefined
    const visible =
      !shown?.hidden && !i.hold[pos & 1] && i.vanished[pos] !== mon.dexNum && !(pos === 1 && i.foeGone && i.capture === null)
    out[keyOf(pos)] = {
      look: form && form.name === mon.name ? form.look : own,
      visible,
      scale,
      fx: shown?.fx ?? null,
      fxKey: shown?.fxKey ?? 0,
      entry: shown?.entry
    }
  }
  return out
}

/** séquences hors attaques d'Ultra-Soleil (reconnues par les noms de leurs ressources, docs/n3ds-attaques.md) */
export const STATUS_SEQUENCE: Record<string, number> = { slp: 843, psn: 844, brn: 845, frz: 846, par: 847, confusion: 848, attract: 849 }
export const STAT_UP = 850
export const STAT_DOWN = 851
export const HEAL = 852

/** séquence d'un effet sur un seul monstre ; null = repli discret (éclat) */
export function extraSequence(ev: Pick<BattleEvent, 'statusAnim' | 'up'>, extra: { status?: boolean; heal?: boolean; animArg?: number }): number | null {
  if (extra.heal) return HEAL
  if (extra.animArg !== undefined) return ev.up ? STAT_UP : STAT_DOWN
  return (ev.statusAnim && STATUS_SEQUENCE[ev.statusAnim]) || null
}

/** l'attaque d'un événement, au format de la scène (game3d/battle/field) */
export function moveOf(ev: BattleEvent): {
  type: 'move'
  who: { side: 'p1' | 'p2'; pos: number }
  targets: { side: 'p1' | 'p2'; pos: number }[]
  move: { num: number; type: string; category: 'Special' | 'Status' }
} {
  const side = (s: 0 | 1): 'p1' | 'p2' => (s ? 'p2' : 'p1')
  const slot = ev.slot ?? 0
  const target = ev.targetSide ?? (ev.side ? 0 : 1)
  const at = ev.targetSlot ?? (target === ev.side ? slot : 0)
  const self = target === ev.side && at === slot
  return {
    type: 'move',
    who: { side: side(ev.side), pos: slot },
    targets: self ? [] : [{ side: side(target), pos: at }],
    move: { num: ev.moveNum ?? 0, type: ev.moveType ?? 'Normal', category: self ? 'Status' : 'Special' }
  }
}


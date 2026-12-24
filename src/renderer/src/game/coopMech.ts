// Portes et interrupteurs de Kanto et Hoenn en coop : retient ce qu'un script joué par le joueur ouvre
// (setmetatile), et le partage à la fin du script. Les scripts d'arrivée et les scènes automatiques de carte
// ne sont pas partagés (ils suivent l'histoire de chacun). En solo, rien ne change.
import { cellKey, MECH_MAX, mechRoom, parseMechMsg, type MechCell } from '@shared/coop/mechSync'
import { getMechSync } from '../net/mechSync'

export interface MechMap { region: string; group: number; index: number }

export const roomOf = (at: MechMap | null | undefined): string | null =>
  at && (at.region === 'kanto' || at.region === 'hoenn') ? mechRoom(at.region, at.group, at.index) : null

export class MechRecorder {
  private depth = 0
  private cells = new Map<string, Map<number, MechCell | null>>() // carte -> case -> dernier état (null : bloquée)
  private entrances = new Set<string>() // cartes où ce script ouvre une entrée (planque, ruine) : chacun la sienne

  /** `isWarp` : cette case de la carte du moment mène ailleurs. */
  constructor(private isWarp: (x: number, y: number) => boolean = () => false) {}

  /** Un setmetatile d'un script joué ; false : la case reste ouverte (un autre joueur l'a ouverte). */
  put(room: string | null, x: number, y: number, id: number, impassable: boolean): boolean {
    const sync = getMechSync()
    if (!sync || !room) return true
    if (impassable && sync.keptOpen(room, x, y)) return false
    if (this.depth > 0) {
      let m = this.cells.get(room)
      if (!m) this.cells.set(room, (m = new Map()))
      m.set(cellKey({ x, y }), impassable ? null : { x, y, id: id & 0x3ff })
      if (!impassable && this.isWarp(x, y)) this.entrances.add(room)
    }
    return true
  }

  /** Entoure un script : seul l'état final des cases part (une porte ouverte puis refermée ne part pas). */
  async during<T>(run: () => Promise<T>): Promise<T> {
    this.depth++
    try {
      return await run()
    } finally {
      if (--this.depth === 0) this.flush()
    }
  }

  private flush(): void {
    for (const [room, m] of this.cells) {
      const open = [...m.values()].filter((c): c is MechCell => !!c)
      if (open.length && !this.entrances.has(room)) getMechSync()?.open(room, open)
    }
    this.cells.clear()
    this.entrances.clear()
  }
}

// Portes reçues sur la carte où je suis, gardées sur le disque : si je sauvegarde derrière l'une d'elles et relance le
// jeu (même seul), elle est encore ouverte. Oubliées dès que je change de carte.
const KEPT_KEY = 'coop-doors-here'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function keptDoors(room: string | null, store: Store = localStorage): MechCell[] {
  try {
    const kept = parseMechMsg({ op: 'state', ...(JSON.parse(store.getItem(KEPT_KEY) ?? 'null') as object | null) })
    if (room && kept?.op === 'state' && kept.room === room) return kept.cells
    store.removeItem(KEPT_KEY)
  } catch {
    // stockage illisible : comme s'il n'y avait rien
  }
  return []
}

export function keepDoors(room: string, cells: MechCell[], store: Store = localStorage): void {
  try {
    const all = new Map([...keptDoors(room, store), ...cells].map((c) => [cellKey(c), c]))
    store.setItem(KEPT_KEY, JSON.stringify({ room, cells: [...all.values()].slice(0, MECH_MAX) }))
  } catch {
    // stockage plein : la porte reste ouverte pour cette partie
  }
}

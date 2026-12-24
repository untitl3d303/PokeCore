// Portes et barrières de Kanto et Hoenn à plusieurs : les cases ouvertes par un script sur une carte (logique pure).
// On ne partage que des ouvertures (bloc passable) : l'ensemble ne fait que grandir, personne n'est enfermé
// par un autre. Jamais de drapeau, d'objet, de dresseur ni de récompense.

export interface MechCell { x: number; y: number; id: number } // case de la carte et bloc passable à y poser

export type MechMsg =
  | { op: 'hello' | 'state'; room: string; cells: MechCell[] } // hello : joueur -> hôte ; state : hôte -> joueur
  | { op: 'bye'; room: string }

export const MECH_MAX = 256
export const MECH_SEEN_MS = 7000

export const mechRoom = (region: 'kanto' | 'hoenn', group: number, index: number): string => `${region[0]}.${group}.${index}`

export const cellKey = (c: { x: number; y: number }): number => c.y * 1024 + c.x

const int = (v: unknown, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= hi

/** Vérifie un message reçu du réseau ; null : on l'ignore. Les bornes de la carte sont revues à la pose. */
export function parseMechMsg(raw: unknown): MechMsg | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.room !== 'string' || !/^[kh]\.\d{1,3}\.\d{1,3}$/.test(r.room)) return null
  if (r.op === 'bye') return { op: 'bye', room: r.room }
  if ((r.op !== 'hello' && r.op !== 'state') || !Array.isArray(r.cells) || r.cells.length > MECH_MAX) return null
  const cells: MechCell[] = []
  for (const c of r.cells as unknown[]) {
    const v = (c ?? {}) as Record<string, unknown>
    if (!int(v.x, 255) || !int(v.y, 255) || !int(v.id, 1023)) return null
    cells.push({ x: v.x, y: v.y, id: v.id })
  }
  return { op: r.op, room: r.room, cells }
}

/** Ce que l'hôte garde d'une carte : cases ouvertes et joueurs présents (dernière nouvelle). */
export interface MechEntry { cells: Map<number, MechCell>; seen: Record<string, number> }

/** Décision de l'hôte ; renvoie les réponses à envoyer (destinataire, message). */
export function hostMech(store: Map<string, MechEntry>, from: string, m: MechMsg, now: number): [string, MechMsg][] {
  if (m.op === 'state') return []
  const e = store.get(m.room) ?? { cells: new Map<number, MechCell>(), seen: {} }
  for (const [name, at] of Object.entries(e.seen)) if (now - at > MECH_SEEN_MS) delete e.seen[name]
  // carte vide : les mécanismes repartent de zéro
  if (!Object.keys(e.seen).length) e.cells.clear()
  if (m.op === 'bye') {
    delete e.seen[from]
    if (!Object.keys(e.seen).length) store.delete(m.room)
    return []
  }
  store.set(m.room, e)
  e.seen[from] = now
  let grew = false
  for (const c of m.cells) {
    const k = cellKey(c)
    if (e.cells.get(k)?.id === c.id || (!e.cells.has(k) && e.cells.size >= MECH_MAX)) continue
    e.cells.set(k, c)
    grew = true
  }
  const state: MechMsg = { op: 'state', room: m.room, cells: [...e.cells.values()] }
  const theirs = new Set(m.cells.map((c) => `${cellKey(c)}:${c.id}`))
  const missing = state.cells.some((c) => !theirs.has(`${cellKey(c)}:${c.id}`))
  const out: [string, MechMsg][] = grew ? Object.keys(e.seen).filter((n) => n !== from).map((n) => [n, state]) : []
  if (missing) out.push([from, state])
  return out
}

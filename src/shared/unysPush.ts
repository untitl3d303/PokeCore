// Déclencheurs d'Unys qui n'agissent que si l'on pousse dans un sens, debout sur leur case.
import type { MapEvents } from './mapEvents'
import type { Dir } from './movement'

export function unysPushScript(events: MapEvents, x: number, y: number, dir: Dir, vars: Record<number, number>): number | null {
  const c = events.coords.find((e) => e.push === dir && e.x === x && e.y === y && (e.trigger === 0 || (vars[e.trigger] ?? 0) === e.value))
  return c?.script ?? null
}

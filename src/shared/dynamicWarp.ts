import type { WarpEvent } from './maps'
import type { TransitionRequest } from './transition'

// Destination « dynamique » de la ROM (carte 127-127) : sorties d'ascenseur.
// La ROM la retient en entrant (carte d'où l'on vient + porte prise) et le panneau la change (setdynamicwarp).
export const DYNAMIC_MAP = 127

export interface DynamicWarp {
  group: number
  map: number
  warpId: number // 255 : arrivée à la case (x, y)
  x: number
  y: number
}

// En passant une porte : si la porte d'arrivée renvoie vers la destination dynamique, on retient la porte de départ.
export function recordDynamic(
  req: TransitionRequest,
  here: { group: number; index: number; warps: WarpEvent[] },
  destWarps: WarpEvent[]
): DynamicWarp | null {
  if (req.kind !== 'warp') return null
  const arrival = destWarps[req.warpId]
  if (!arrival || arrival.group !== DYNAMIC_MAP) return null
  const from = here.warps.findIndex((w) => w.x === req.x && w.y === req.y)
  if (from < 0) return null
  return { group: here.group, map: here.index, warpId: from, x: req.x, y: req.y }
}

// Remplace une demande vers 127-127 par la destination retenue (null si on n'en connaît pas).
export function resolveDynamic(req: TransitionRequest, dyn: DynamicWarp | null): TransitionRequest | null {
  if (req.kind === 'edge' || req.group !== DYNAMIC_MAP || req.index !== DYNAMIC_MAP) return req
  if (!dyn) return null
  return dyn.warpId !== 255
    ? { kind: 'warp', group: dyn.group, index: dyn.map, warpId: dyn.warpId, x: 0, y: 0 }
    : { kind: 'pos', group: dyn.group, index: dyn.map, x: dyn.x, y: dyn.y }
}

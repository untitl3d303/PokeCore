// Intérieurs : les cases loin de la pièce dessinée sont du vide « libre » dans la ROM (le jeu n'y laisse jamais aller,
// grâce à ses scripts). On les ferme, sans toucher aux portes ni aux cases au bord de l'image.
import type { ViewBox } from '../../../shared/maps'

const MARGIN = 40 // pixels : une entrée ou un étage peut dépasser un peu l'image

export function closeVoid(m: { width: number; collision: number[]; lift?: number[]; warps: { x: number; y: number }[] }, view: ViewBox | undefined): number[] {
  if (!view) return m.collision
  const doors = new Set(m.warps.map((p) => p.y * m.width + p.x))
  return m.collision.map((c, i) => {
    const x = (i % m.width) * 16 + 8
    const y = Math.floor(i / m.width) * 16 + 8 - (m.lift?.[i] ?? 0)
    const near = x >= view.x - MARGIN && x <= view.x + view.w + MARGIN && y >= view.y - MARGIN && y <= view.y + view.h + MARGIN
    return near || doors.has(i) ? c : 1
  })
}

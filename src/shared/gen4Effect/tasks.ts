// Petits calculs des tâches d'animation : interpolation entière, secousse, ovale (logique pure).

/** Une tâche avance d'une image à chaque appel ; faux = terminée. */
export type Task = () => boolean

/** De (ax, ay) à (bx, by) en `steps` images ; next() donne la position, null quand c'est fini. */
export function lerp(ax: number, bx: number, ay: number, by: number, steps: number): () => { x: number; y: number } | null {
  const n = Math.max(1, steps)
  let i = 0
  return () => (i >= n ? null : (i++, { x: ax + Math.trunc(((bx - ax) * i) / n), y: ay + Math.trunc(((by - ay) * i) / n) }))
}

/** Secousse du jeu : toutes les `interval` images on passe de +étendue à 0 puis -étendue ; `amount` cycles de 4. */
export function shake(ex: number, ey: number, interval: number, amount: number): () => { x: number; y: number } | null {
  let count = interval
  let left = amount
  let cycle = 0
  let x = 0
  let y = 0
  let px = -ex
  let py = -ey
  return () => {
    if (!left) return null
    if (++count >= interval) {
      count = 0
      const nx = px === 0 ? 0 : -px
      const ny = py === 0 ? 0 : -py
      px = x
      py = y
      x = nx
      y = ny
      if (++cycle >= 4) (cycle = 0), left--
    }
    return { x, y }
  }
}

/** Arc : ligne droite plus une bosse de hauteur `radius` pixels (vers le haut). */
export function parabola(ax: number, bx: number, ay: number, by: number, steps: number, radius: number): () => { x: number; y: number } | null {
  const line = lerp(ax, bx, ay, by, steps)
  let i = 0
  return () => {
    const p = line()
    if (!p) return null
    i++
    return { x: p.x, y: p.y - Math.trunc(Math.sin((Math.PI * i) / Math.max(1, steps)) * radius) }
  }
}

/** Parcours d'un ovale : angles en degrés de départ et d'arrivée pour x (sinus) et y (cosinus). */
export function oval(sx: number, ex: number, sy: number, ey: number, rx: number, ry: number, steps: number): () => { x: number; y: number } | null {
  const n = Math.max(1, steps)
  let i = 0
  const rad = (d: number): number => (d * Math.PI) / 180
  return () => {
    if (i >= n) return null
    i++
    return { x: Math.trunc(Math.sin(rad(sx + ((ex - sx) * i) / n)) * rx), y: Math.trunc(Math.cos(rad(sy + ((ey - sy) * i) / n)) * ry) }
  }
}

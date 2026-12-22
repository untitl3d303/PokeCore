// Éclairage du décor de 4e génération : petit fichier texte de la ROM, un réglage par moment de la journée
// (4 lumières directionnelles puis les couleurs du matériau, en 0-31). On garde celui de midi.
import { LIFT } from './gen4Heights'

type V3 = [number, number, number]

export interface Light {
  end: number // fin du réglage, en demi-secondes depuis minuit
  lights: { color: V3; dir: V3 }[] // les 4 lumières ; couleur nulle = éteinte
  diffuse: V3
  ambient: V3
  specular: V3
  emission: V3
}

export const NOON = 21600

export function parseLights(text: string): Light[] {
  const out: Light[] = []
  for (const bloc of text.split(/\r?\n\r?\n/)) {
    const rows = bloc.split(/\r?\n/).filter(Boolean).map((r) => r.split(',').filter(Boolean).map(Number))
    if (rows.length < 9 || rows.slice(0, 9).some((r) => r.some(Number.isNaN))) continue
    const rgb = (r: number[]): V3 => [r[0], r[1], r[2]]
    out.push({
      end: rows[0][0],
      lights: rows.slice(1, 5).map((r) => (r[0] === 1 ? { color: [r[1], r[2], r[3]] as V3, dir: [r[4] / 4096, r[5] / 4096, r[6] / 4096] as V3 } : { color: [0, 0, 0] as V3, dir: [0, 0, 0] as V3 })),
      diffuse: rgb(rows[5]),
      ambient: rgb(rows[6]),
      specular: rgb(rows[7]),
      emission: rgb(rows[8])
    })
  }
  return out
}

export const noonLight = (all: Light[]): Light | null => all.find((l) => l.end > NOON) ?? all[all.length - 1] ?? null

// direction du regard de la caméra (vers le bas et vers le nord)
const VIEW: V3 = [0, -1 / Math.hypot(1, LIFT), -LIFT / Math.hypot(1, LIFT)]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Couleur (0-31) d'un sommet : émission + pour chaque lumière allumée (diffus + ambiant + reflet). */
export function shadeVertex(l: Light, normal: V3, mask: number): V3 {
  const out: V3 = [...l.emission]
  l.lights.forEach((light, i) => {
    if (!(mask & (1 << i))) return
    const d = Math.max(0, -dot(light.dir, normal))
    const half: V3 = [light.dir[0] + VIEW[0], light.dir[1] + VIEW[1], light.dir[2] + VIEW[2]]
    const n = Math.hypot(...half) || 1
    const c = Math.max(0, -dot(half, normal) / n)
    const s = Math.max(0, 2 * c * c - 1)
    for (let k = 0; k < 3; k++) out[k] += (light.color[k] * (l.diffuse[k] * d + l.ambient[k] + l.specular[k] * s)) / 31
  })
  return [Math.min(31, out[0]), Math.min(31, out[1]), Math.min(31, out[2])]
}

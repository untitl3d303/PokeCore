// Lumière et brouillard de la vue en 3D d'Unys, calcul pur. La ROM donne, par réglage, une suite de fiches de 52 octets
// (fin = heure d'une période du jour + minutes ; 4 lumières ; couleurs du matériau, du brouillard et du fond). Le jeu prend
// la fiche en cours et, quand elle change, fond la précédente dans la nouvelle en 60 images (2 secondes).

const SIZE = 52
export const FADE_MS = 2000
/** Place de chaque valeur dans `now` : couleurs 0-31 (3 par valeur), puis directions unitaires. */
export const L_COLOR = 0 // 4 lumières
export const L_DIR = 12
export const L_DIFFUSE = 24
export const L_AMBIENT = 27
export const L_SPECULAR = 30
export const L_EMISSION = 33
export const L_FOG = 36
export const L_CLEAR = 39
export const L_FLOATS = 42

/** Ce que la zone dit de sa lumière et de son brouillard. */
export interface FieldAir {
  lights: Uint8Array // le fichier de lumières de son décor, tel quel
  hours: number[] // heure de début de chaque période, pour la saison
  fog: { offset: number; slope: number } | null
  wBuffer: boolean // profondeur comptée en distance (sinon en z, comme une projection)
  actor?: number[] | null // matières des personnages : normale x y z, puis diffus, ambiant, reflet, émission (0-31)
  edges?: number[] | null // contours : 8 couleurs 15 bits, choisies par l'identifiant de polygone
}

export interface LightEntry {
  end: number // secondes depuis minuit
  values: Float32Array // L_FLOATS
}

export function parseFieldLights(b: Uint8Array, hours: readonly number[]): LightEntry[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  return Array.from({ length: Math.floor(b.length / SIZE) }, (_, i): LightEntry => {
    const o = i * SIZE
    const values = new Float32Array(L_FLOATS)
    const color = (at: number, to: number): void => {
      const c = v.getUint16(o + at, true)
      for (let k = 0; k < 3; k++) values[to + k] = (c >> (5 * k)) & 31
    }
    for (let n = 0; n < 4; n++) {
      if (!b[o + 4 + n]) continue
      color(8 + n * 2, L_COLOR + n * 3)
      const d = [0, 2, 4].map((k) => v.getInt16(o + 16 + n * 6 + k, true))
      const len = Math.hypot(...d) || 1
      for (let k = 0; k < 3; k++) values[L_DIR + n * 3 + k] = d[k] / len
    }
    ;[L_DIFFUSE, L_AMBIENT, L_SPECULAR, L_EMISSION, L_FOG, L_CLEAR].forEach((to, n) => color(40 + n * 2, to))
    return { end: (hours[v.getUint16(o, true)] ?? 0) * 3600 + v.getInt16(o + 2, true) * 60, values }
  })
}

/** La fiche en cours à `seconds` : la première dont la fin n'est pas passée ; aucune (fin de soirée) : la première. */
export function lightIndex(entries: readonly LightEntry[], seconds: number): number {
  let prev = 0
  for (let i = 0; i < entries.length; i++) {
    if (prev <= seconds && entries[i].end > seconds) return i
    prev = entries[i].end
  }
  return 0
}

/** La lumière affichée : `update` à chaque image, aucun objet neuf. */
export class FieldLighting {
  readonly now = new Float32Array(L_FLOATS)
  private from = new Float32Array(L_FLOATS)
  private entries: LightEntry[] = []
  private index = -1
  private since = -Infinity
  private fresh = true

  /** Nouveau réglage (autre zone) : fondu depuis ce qui est affiché. */
  set(air: FieldAir): void {
    this.entries = parseFieldLights(air.lights, air.hours)
    this.index = -1
  }

  /** `seconds` depuis minuit, `ms` l'horloge d'affichage. */
  update(seconds: number, ms: number): void {
    if (!this.entries.length) return
    const i = lightIndex(this.entries, seconds)
    if (i !== this.index) {
      this.index = i
      this.from.set(this.now)
      this.since = this.fresh ? -Infinity : ms
      this.fresh = false
    }
    const to = this.entries[i].values
    const t = Math.min(1, Math.max(0, (ms - this.since) / FADE_MS))
    for (let k = 0; k < L_FLOATS; k++) this.now[k] = this.from[k] + (to[k] - this.from[k]) * t
    for (let n = 0; n < 4; n++) {
      const o = L_DIR + n * 3
      const len = Math.hypot(this.now[o], this.now[o + 1], this.now[o + 2])
      if (len > 0) for (let k = 0; k < 3; k++) this.now[o + k] /= len
    }
  }
}

/** Part du matin (0), du jour (1), du soir (2) ou de la nuit (3) : pour les objets qui changent avec l'heure. */
export function dayPart(hours: readonly number[], hour: number): number {
  if (hour >= hours[0] && hour < hours[1]) return 0
  if (hour >= hours[1] && hour < hours[2]) return 1
  if (hour >= hours[2] && hour < hours[3]) return 2
  return 3
}

/** Largeur d'un des 32 pas de la table de densité, en unités de profondeur (15 bits). */
export const fogStep = (slope: number): number => 0x400 / (1 << slope)

/** Densité (0 à 1) à une profondeur ; table du jeu : i * 4 + (i * 4) / 32, sur 128. */
export function fogDensity(depth: number, offset: number, slope: number): number {
  const t = Math.min(31, Math.max(0, (depth - offset) / fogStep(slope)))
  const d = t * 4.125
  return d >= 127 ? 1 : d / 128
}

/**
 * Teinte (0 à 1) des personnages sous la lumière du moment : la console les éclaire par la première lumière, avec leur
 * propre normale et leurs propres matières. `front` : le regard de la caméra.
 */
export function actorTint(light: Float32Array, actor: readonly number[] | null | undefined, front: ArrayLike<number>, out: Float32Array): Float32Array {
  if (!actor) return out.fill(1)
  const len = Math.hypot(actor[0], actor[1], actor[2]) || 1
  const nx = actor[0] / len
  const ny = actor[1] / len
  const nz = actor[2] / len
  const d = Math.max(0, -(light[L_DIR] * nx + light[L_DIR + 1] * ny + light[L_DIR + 2] * nz))
  const hx = light[L_DIR] + front[0]
  const hy = light[L_DIR + 1] + front[1]
  const hz = light[L_DIR + 2] + front[2]
  const h = Math.hypot(hx, hy, hz) || 1
  let s = Math.max(0, -(hx * nx + hy * ny + hz * nz) / h)
  s = Math.max(0, 2 * s * s - 1)
  for (let k = 0; k < 3; k++) out[k] = Math.min(31, actor[12 + k] + (light[L_COLOR + k] * (actor[3 + k] * d + actor[6 + k] + actor[9 + k] * s)) / 31) / 31
  return out
}

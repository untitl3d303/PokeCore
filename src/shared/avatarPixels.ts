// Base du découpage des sprites du personnage (avatarSeg) : tailles, étiquettes, lecture des pixels, couleurs.

export const FRAME_W = 16
export const FRAME_H = 32
export const FRAME_COUNT = 9
export const RUN_FRAME_COUNT = 18 // + course de Red/Leaf (images 9-17 : face, dos, côté ; shared/gait.ts)

export interface PartSheet {
  width: number
  height: number
  frames: number
  pixels: Uint8Array // index de palette, 0 = transparent ; largeur de planche = width * frames
  pal: number[] // 16 couleurs RGB 24 bits
}

// Étiquettes des pixels (0 = vide).
export const FACE = 1
export const HAIR = 2
export const HAT = 3
export const ACC = 4
export const TOP = 5
export const BOTTOM = 6
export const SHOES = 7

export interface Seg {
  label: (f: number) => void // découpe l'image f si ce n'est pas déjà fait : à appeler avant de lire `lab` ou `skin`
  s: PartSheet
  frames: number // images découpées (9, ou 18 avec la course)
  eye: number // ligne des yeux (image de face, debout)
  chin: number // dernière ligne du visage
  waist: number // première ligne du bas
  feet: number // dernière ligne (image de face, debout)
  bob: number[] // décalage vertical de chaque image (pas de marche)
  outline: Set<number> // cases de palette du contour (noir)
  lab: Uint8Array // étiquette de chaque pixel (même disposition que s.pixels)
  skin: Uint8Array // 1 si le pixel est de la peau (prend le teint choisi)
}

export const STANDING = [0, 1, 2, 0, 0, 1, 1, 2, 2, 0, 0, 0, 1, 1, 1, 2, 2, 2] // image debout de la même vue (course comprise)
export const lum = (c: number): number => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255)
export const hue = (c: number): number => {
  const r = (c >> 16) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b)
  if (d === 0) return 0
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}
export const sat = (c: number): number => {
  const r = c >> 16, g = (c >> 8) & 255, b = c & 255
  const mx = Math.max(r, g, b)
  return mx ? (mx - Math.min(r, g, b)) / mx : 0
}
export const neutral = (c: number): boolean => sat(c) < 0.25
// même famille de couleur : deux gris/blancs, ou même teinte franche
export const sameFamily = (a: number, b: number): boolean =>
  neutral(a) ? neutral(b) : !neutral(b) && Math.min(Math.abs(hue(a) - hue(b)), 360 - Math.abs(hue(a) - hue(b))) < 15
// teinte chaude de peau (rouge >= vert >= bleu)
export const warm = (c: number): boolean => {
  const r = c >> 16, g = (c >> 8) & 255, b = c & 255
  return r >= 100 && r >= g && g >= b - 8 && r - b >= 25
}

// Dégradés de 3 couleurs (cases 5-7, 8-10, 11-13 de plus en plus foncées, 14 blanc, 15 noir) : n° 1-3 par case, null sinon.
export function rampGroups(pal: number[]): Int8Array | null {
  const g = new Int8Array(16)
  for (const [k, a] of [[1, 5], [2, 8], [3, 11]]) {
    if (!(lum(pal[a]) > lum(pal[a + 1]) && lum(pal[a + 1]) > lum(pal[a + 2]))) return null
    g[a] = g[a + 1] = g[a + 2] = k
  }
  return lum(pal[14]) > 200 && lum(pal[15]) < 45 ? g : null
}

export const px = (s: PartSheet, f: number, x: number, y: number): number =>
  x < 0 || y < 0 || x >= FRAME_W || y >= FRAME_H ? 0 : s.pixels[y * s.width * s.frames + f * s.width + x]
export const at = (s: PartSheet, f: number, x: number, y: number): number => y * s.width * s.frames + f * s.width + x

export function usable(s: PartSheet | undefined): s is PartSheet {
  return !!s && s.width === FRAME_W && s.height === FRAME_H && s.frames >= FRAME_COUNT && s.pixels.length >= FRAME_W * FRAME_H * s.frames
}

export const N4 = [[-1, 0], [1, 0], [0, -1], [0, 1]]

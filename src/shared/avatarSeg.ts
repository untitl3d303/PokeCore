// Découpage d'un sprite de marche 16x32 de la ROM en pièces (visage, cheveux, chapeau, accessoire, haut, bas, chaussures).
// Les palettes de la ROM sont partagées (une même case sert de cheveux à Leaf et d'ombre du visage à Red) :
// on découpe donc par position (squelette commun à tous les personnages : tête, yeux, menton, taille, pieds)
// et par régions de couleur reliées, jamais par numéro de palette seul.
import { FRAME_COUNT, FRAME_H, FRAME_W, HAIR, RUN_FRAME_COUNT, STANDING, at, hue, lum, neutral, px, rampGroups, sameFamily, sat, usable, warm, type PartSheet, type Seg } from './avatarPixels'
import { labelFrame, type Marks } from './avatarLabel'

export * from './avatarPixels'

const cache = new WeakMap<PartSheet, Seg | null>()

// null si ce n'est pas un personnage vu de face avec deux yeux (objets, monstres, rochers...).
export function segment(s: PartSheet | undefined): Seg | null {
  if (!usable(s)) return null
  if (cache.has(s)) return cache.get(s)!
  const seg = build(s)
  cache.set(s, seg)
  return seg
}

function build(s: PartSheet): Seg | null {
  const outline = new Set<number>()
  for (let i = 1; i < 16; i++) if (lum(s.pal[i]) < 45 && sat(s.pal[i]) < 0.6) outline.add(i) // noir (un rouge très foncé est une ombre)
  const solid = (v: number): boolean => v !== 0 && !outline.has(v)
  const lightSkin = (v: number): boolean => solid(v) && warm(s.pal[v]) && lum(s.pal[v]) > 110
  // yeux : deux pixels de contour symétriques (6/9 ou 5/10) avec de la peau entre et autour
  let eye = -1
  let ex = 6
  for (let y = 14; y <= 26 && eye < 0; y++)
    for (const x of [6, 5]) {
      const x2 = 15 - x
      if (!outline.has(px(s, 0, x, y)) || !outline.has(px(s, 0, x2, y))) continue
      const m = px(s, 0, 7, y)
      if (!lightSkin(m) || px(s, 0, 8, y) !== m || !solid(px(s, 0, x - 1, y)) || !solid(px(s, 0, x2 + 1, y))) continue
      eye = y
      ex = x
      break
    }
  // lunettes ou yeux fermés : deux pixels symétriques de même couleur non-peau entre la peau
  for (let y = 14; y <= 26 && eye < 0; y++)
    for (const x of [6, 5]) {
      const a = px(s, 0, x, y), m = px(s, 0, 7, y)
      if (!a || lightSkin(a) || px(s, 0, 15 - x, y) !== a || !lightSkin(m) || px(s, 0, 8, y) !== m) continue
      if (!solid(px(s, 0, x - 1, y)) || !solid(px(s, 0, 16 - x, y))) continue
      eye = y
      ex = x
      break
    }
  if (eye < 0) return null
  const skinC = new Set<number>()
  for (const [x, y] of [[7, eye], [8, eye], [ex - 1, eye], [16 - ex, eye], [6, eye + 1], [7, eye + 1], [8, eye + 1], [9, eye + 1]]) {
    const v = px(s, 0, x, y)
    if (lightSkin(v)) skinC.add(v)
  }
  const skinHue = [...skinC].reduce((t, v) => t + hue(s.pal[v]), 0) / skinC.size
  // autres teintes de peau : seulement celles du visage vu de face (le brun clair des cheveux de Red a la même teinte)
  const inFace = new Set<number>()
  for (let y = eye - 2; y <= eye + 3; y++) for (let x = 3; x < 13; x++) inFace.add(px(s, 0, x, y))
  for (let i = 1; i < 16; i++) if (inFace.has(i) && lightSkin(i) && Math.abs(hue(s.pal[i]) - skinHue) < 12) skinC.add(i)
  // menton : dernière ligne de peau au centre (une ligne de bouche tolérée)
  let chin = eye
  for (let y = eye + 1; y < FRAME_H; y++) {
    const c = skinC.has(px(s, 0, 7, y)) || skinC.has(px(s, 0, 8, y))
    if (c) chin = y
    else if (!(skinC.has(px(s, 0, 7, y + 1)) || skinC.has(px(s, 0, 8, y + 1)))) break
  }
  const rowTop = (f: number): number => {
    for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (px(s, f, x, y)) return y
    return 0
  }
  const rowBottom = (f: number): number => {
    for (let y = FRAME_H - 1; y >= 0; y--) for (let x = 0; x < FRAME_W; x++) if (px(s, f, x, y)) return y
    return FRAME_H - 1
  }
  const frames = Math.min(s.frames, s.frames >= RUN_FRAME_COUNT ? RUN_FRAME_COUNT : FRAME_COUNT)
  const bob = STANDING.slice(0, frames).map((st, f) => rowTop(f) - rowTop(st))
  // entrejambe : première ligne vide au centre avec deux jambes autour
  let gap = rowBottom(0) + 1
  for (let y = chin + 2; y < FRAME_H; y++) {
    if (px(s, 0, 7, y) || px(s, 0, 8, y)) continue
    let l = false, r = false
    for (let x = 0; x < 7; x++) if (px(s, 0, x, y)) l = true
    for (let x = 9; x < FRAME_W; x++) if (px(s, 0, x, y)) r = true
    if (l && r) {
      gap = y
      break
    }
  }
  // taille : on remonte depuis les jambes tant que les couleurs des jambes continuent
  const count = new Map<number, number>()
  for (let y = gap - 2; y < gap; y++) for (let x = 3; x < 13; x++) {
    const v = px(s, 0, x, y)
    if (solid(v) && !skinC.has(v)) count.set(v, (count.get(v) ?? 0) + 1)
  }
  const legC = new Set([...count].filter(([, n]) => n >= 2).map(([v]) => v))
  let waist = Math.max(chin + 2, gap - 1)
  while (waist - 1 >= chin + 2) {
    let n = 0
    for (let x = 4; x < 12; x++) if (legC.has(px(s, 0, x, waist - 1))) n++
    if (n < 2) break
    waist--
  }
  // couleurs de la tête : cheveux = bas de la tête vue de dos ; chapeau = haut de la tête, absent du bas vu de dos
  const hairC = new Set<number>()
  for (let y = eye; y <= eye + 1; y++) for (let x = 2; x < 14; x++) {
    const v = px(s, 1, x + 0, y + bob[1])
    if (solid(v) && !skinC.has(v)) hairC.add(v)
  }
  const hatC = new Set<number>()
  let hasHat = true
  for (const f of [0, 1]) {
    const t = rowTop(f)
    for (let y = t; y <= t + 1; y++) for (let x = 0; x < FRAME_W; x++) {
      const v = px(s, f, x, y)
      if (solid(v) && !skinC.has(v)) {
        if (hairC.has(v) && lum(s.pal[v]) >= 100) hasHat = false // même couleur claire en haut et en bas : rien que des cheveux
        if (!hairC.has(v)) hatC.add(v)
      }
    }
  }
  // un chapeau coiffe le haut de la tête (au moins la moitié des 3 premières lignes) : sinon ce sont des reflets dans les cheveux
  let inHat = 0, total = 0
  for (let y = rowTop(0); y <= rowTop(0) + 2; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, 0, x, y)
    if (!solid(v)) continue
    total++
    if (hatC.has(v)) inHat++
  }
  if (inHat * 2 < total) hasHat = false
  if (!hasHat) hatC.clear()
  // blanc/gris en haut et gris en bas vu de dos = cheveux blancs, pas un chapeau
  for (const h of [...hatC]) if (neutral(s.pal[h]) && [...hairC].some((c) => neutral(s.pal[c]))) {
    hatC.delete(h)
    hairC.add(h)
  }
  // même teinte franche qu'une couleur du chapeau (et pas des cheveux) = chapeau
  for (let i = 1; i < 16; i++)
    if (solid(i) && !hairC.has(i) && !skinC.has(i) && !neutral(s.pal[i]) && [...hatC].some((h) => sameFamily(s.pal[h], s.pal[i]))) hatC.add(i)
  // Palettes de PNJ en dégradés de 3 couleurs (cases 5-7, 8-10, 11-13, du clair au foncé ; vérifié sur la palette) :
  // une couleur du chapeau dans le même dégradé qu'une couleur des cheveux = reflet des cheveux, pas un chapeau.
  const ramp = rampGroups(s.pal)
  if (ramp)
    for (const h of [...hatC])
      if (ramp[h] && [...hairC].some((c) => ramp[c] === ramp[h])) {
        hatC.delete(h)
        hairC.add(h)
      }
  let shoeC = new Set<number>()
  const feet = rowBottom(0)
  for (let y = feet - 1; y <= feet; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, 0, x, y)
    if (solid(v) && !skinC.has(v)) shoeC.add(v)
  }
  shoeC = new Set([...shoeC].filter((v) => !legC.has(v) || gap > feet))

  const marks = (f: number, longHair: boolean): Marks => ({ outline, skinC, hairC, hatC, shoeC, longHair, eye: eye + bob[f], chin: chin + bob[f], waist: waist + bob[f], gap: gap + bob[f], feet: rowBottom(f) })
  let lab = new Uint8Array(s.pixels.length)
  let skin = new Uint8Array(s.pixels.length)
  // cheveux longs : vus de face, des cheveux descendent sous le menton (sinon : sac à dos, col...)
  labelFrame(s, 0, marks(0, true), lab, skin)
  let longHair = false
  for (let y = chin + 1; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (lab[at(s, 0, x, y)] === HAIR) longHair = true
  lab = new Uint8Array(s.pixels.length)
  skin = new Uint8Array(s.pixels.length)
  // image par image, à la demande : les listes n'ont besoin que de la pose debout
  const done = new Set<number>()
  const label = (f: number): void => {
    if (f >= frames || done.has(f)) return
    done.add(f)
    labelFrame(s, f, marks(f, longHair), lab, skin)
  }
  return { label, s, frames, eye, chin, waist, feet, bob, outline, lab, skin }
}


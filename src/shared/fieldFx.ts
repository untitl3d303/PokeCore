// Effets de terrain des CS (Coupe, Éclate-Roc, Force, Vol, Flash) et monture de Surf : données lues dans la ROM
// (src/main/gbaFieldFx.ts) + déroulé image par image (60 images par seconde, comme la console).

export interface BlobDir {
  frame: number // image de la planche de la monture
  flip: boolean // retournée horizontalement
}

export interface FieldFxMeta {
  cutSe: number | null // son joué quand l'arbre est coupé (FR : 121)
  smashSe: number | null // son joué quand le rocher se brise (FR : 124)
  flySe?: number | null // VOL, FLASH, PLONGÉE (absents d'un ancien cache : silence)
  flashSe?: number | null
  diveSe?: number | null
  blobDirs: BlobDir[] | null // monture de Surf : bas, haut, gauche, droite
  band: boolean // bandeau extérieur extrait (fieldmove-band.png)
  bandIndoor: boolean // tuiles du bandeau intérieur extraites (fieldmove-band-in.png)
}

// Numéros des effets de terrain de FR/LG (table des scripts d'effets, vérifiée sur la ROM FR).
export const FLDEFF = { cutTree: 2, showMon: 6, surfBlob: 8, rockSmash: 37, strength: 40 } as const

export const SURF_BLOB_ID = 1000 // planche de la monture de Surf (hors des numéros d'objets d'événement de la ROM)

// IsMapTypeOutdoors de la ROM : ville, cité, route, sous l'eau, route maritime.
export function isOutdoorType(mapType: number): boolean {
  return [1, 2, 3, 5, 6].includes(mapType)
}

export const BLOB_DIR_INDEX = { down: 0, up: 1, left: 2, right: 3 } as const

// Mouvements « arbre coupé » (0x69) et « rocher brisé » (0x68) : animation 1 des objets 95 et 96 (vérifié sur la ROM FR).
export const CUT_TREE_ANIM: [number, number][] = [[0, 6], [1, 6], [2, 6], [3, 6]]
export const ROCK_SMASH_ANIM: [number, number][] = [[0, 8], [1, 8], [2, 8], [3, 8]]
// Pose « attaque de terrain » du héros : animation 0 de l'objet 3 (Red) / 10 (Leaf), images 0 à 4.
export const FIELD_POSE_ANIM: [number, number][] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 8]]
export const FIELD_POSE_GFX = 3

/** Image d'une animation [image, durée] au temps `t` (en images) ; la dernière image reste affichée. */
export function animFrameAt(anim: [number, number][], t: number): number {
  let acc = 0
  for (const [f, d] of anim) {
    acc += d
    if (t < acc) return f
  }
  return anim[anim.length - 1][0]
}

export function animLength(anim: [number, number][]): number {
  return anim.reduce((s, [, d]) => s + d, 0)
}

// Monture de Surf : elle flotte (UpdateBobbingEffect) : +1 pixel toutes les 4 images, sens inversé toutes les 16 ;
// le joueur suit le même décalage. Période : 32 images.
export function surfBobAt(t: number): number {
  const k = ((Math.floor(t) % 32) + 32) % 32
  // simulation exacte d'une période : y += v quand (t & 3) == 0, puis v = -v quand (t & 15) == 0
  let y = 0
  let v = 1
  for (let i = 1; i <= k; i++) {
    if ((i & 3) === 0) y += v
    if ((i & 15) === 0) v = -v
  }
  return y
}

// Bandeau « montrer le monstre » (écran 240x160) : il s'ouvre au centre (4 px par image de chaque côté, jusqu'à 80 px de haut),
// le monstre arrive de la droite (x 320 -> 120, 20 px par image), reste le temps du cri, repart à gauche puis le bandeau se referme.
// Reconstitution des tâches de la ROM (vitesses du jeu d'origine).
export const BAND_HALF = 40
const OPEN = BAND_HALF / 4
const SLIDE = (320 - 120) / 20
const LEAVE = Math.ceil((120 + 64) / 20)

export interface BandState {
  half: number // demi-hauteur visible du bandeau (0 à 40 px)
  monX: number | null // centre du monstre sur l'écran de 240 px (null : pas encore là ou parti)
  scroll: number // décalage des traînées (elles filent vers la gauche, 16 px par image)
  done: boolean
}

export const BAND_CRY_AT = OPEN + SLIDE // le monstre est arrivé au centre : son cri

export function bandLength(hold: number): number {
  return OPEN + SLIDE + hold + LEAVE + OPEN
}

export function bandAt(t: number, hold: number): BandState {
  const scroll = Math.floor(t) * 16
  if (t < OPEN) return { half: Math.floor(t + 1) * 4, monX: null, scroll, done: false }
  let u = t - OPEN
  if (u < SLIDE) return { half: BAND_HALF, monX: Math.max(120, 320 - Math.floor(u + 1) * 20), scroll, done: false }
  u -= SLIDE
  if (u < hold) return { half: BAND_HALF, monX: 120, scroll, done: false }
  u -= hold
  if (u < LEAVE) return { half: BAND_HALF, monX: 120 - Math.floor(u + 1) * 20, scroll, done: false }
  u -= LEAVE
  if (u < OPEN) return { half: Math.max(0, BAND_HALF - Math.floor(u + 1) * 4), monX: null, scroll, done: false }
  return { half: 0, monX: null, scroll, done: true }
}

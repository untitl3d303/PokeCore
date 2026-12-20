// Météos de Hoenn sans sprites de gouttes : nuages (1), sécheresse (12), bulles (14) : données lues dans la ROM
// (main/gbaClouds.ts, gbaDrought.ts, gbaBubbles.ts) et petits calculs image par image (rendu : renderer/game/*Fx.ts).

// Nuages : 3 sprites 64×64 posés sur des cases de la carte, qui dérivent d'1 px toutes les 2 images vers la gauche.
// Mélange du jeu : nuage × eva/16 + décor × evb/16.
export interface WeatherClouds {
  png: string // 64×64
  spots: { x: number; y: number }[] // cases de la carte (x, y) du centre de chaque nuage
  eva: number
  evb: number
}
export const cloudShift = (frames: number): number => Math.floor(frames / 2)

// Bulles : une naît à la position suivante de la liste quand le compteur dépasse le délai suivant ; elle monte de 3 px par image
// pendant 120 images en ondulant (x2 : +1 puis -1 toutes les 5 images, entre 0 et 5).
export interface WeatherBubbles {
  png: string // frames.length images 8×8 empilées
  frames: number[] // durée de chaque image
  coords: number[][] // départs (x, y), repère de l'écran GBA 240×160 (centre du sprite)
  delays: number[] // délais entre deux départs
}
export const BUBBLE_LIFE = 120
export interface Bubble {
  x: number
  y: number
  age: number
  wave: number
  x2: number
  dir: number
  ay: number // ordonnée du haut de l'écran GBA à la naissance (la bulle reste accrochée au décor)
}
export interface BubbleSpawner {
  delayIndex: number
  counter: number
  coordIndex: number
}
export const newSpawner = (b: WeatherBubbles): BubbleSpawner => ({ delayIndex: 0, counter: b.delays[0], coordIndex: 0 })
// Une image : le générateur compte, crée une bulle quand le délai est dépassé ; les bulles vivantes avancent (celles de 120 images meurent).
export function stepBubbles(b: WeatherBubbles, s: BubbleSpawner, live: Bubble[], spawn: boolean, ay = 0): { spawner: BubbleSpawner; live: Bubble[] } {
  const out = live.flatMap((v): Bubble[] => {
    let { wave, x2, dir } = v
    wave += 2
    if (wave > 8) {
      wave = 0
      if (dir === 0) {
        x2++
        if (x2 > 4) dir = 1
      } else {
        x2--
        if (x2 <= 0) dir = 0
      }
    }
    return v.age + 1 >= BUBBLE_LIFE ? [] : [{ ...v, y: v.y - 3, age: v.age + 1, wave, x2, dir }]
  })
  let sp = s
  if (spawn) {
    sp = { ...s, counter: s.counter + 1 }
    if (sp.counter > b.delays[sp.delayIndex]) {
      const [x, y] = b.coords[sp.coordIndex]
      out.push({ x, y, age: 0, wave: 0, x2: 0, dir: 0, ay })
      sp = { delayIndex: (sp.delayIndex + 1) % b.delays.length, counter: 0, coordIndex: (sp.coordIndex + 1) % b.coords.length }
    }
  }
  return { spawner: sp, live: out }
}
// Image de l'éclat d'une bulle selon son âge.
export function bubbleFrame(frames: number[], age: number): number {
  const total = frames.reduce((a, b) => a + b, 0)
  let t = total > 0 ? age % total : 0
  for (let i = 0; i < frames.length; i++) {
    if (t < frames[i]) return i
    t -= frames[i]
  }
  return 0
}

// Sécheresse : les 6 tables de couleurs de la ROM, réduites à une courbe de 16 valeurs 0..31 chacune (canal d'entrée sur 4 bits).
export interface WeatherDrought {
  curves: number[][]
}
// Étapes (code de la sécheresse) : à l'image 6 k la table k - 1 (montée, jusqu'à la 5 à l'image 36), puis vague : minuteur +3
// (mod 128) depuis 60, table = ((sinus × 256 du minuteur - 1) >> 6) + 2 entre 1 et 5 (frames = images écoulées).
export function droughtTable(frames: number): number {
  const rise = 6 * 6
  if (frames <= rise) return Math.max(0, Math.floor(frames / 6) - 1)
  const timer = (60 + 3 * (frames - rise)) & 0x7f
  const s = Math.round(Math.sin((timer * Math.PI) / 128) * 256)
  return ((s - 1) >> 6) + 2
}
// Courbe -> gain et décalage linéaires (moindres carrés, entrée et sortie 0..1) pour un filtre de couleur.
export function curveFit(c: number[]): { gain: number; offset: number } {
  const n = c.length
  let sx = 0
  let sy = 0
  let sxx = 0
  let sxy = 0
  c.forEach((v, i) => {
    const x = i / 15
    const y = v / 31
    sx += x
    sy += y
    sxx += x * x
    sxy += x * y
  })
  const gain = (n * sxy - sx * sy) / (n * sxx - sx * sx)
  return { gain, offset: (sy - gain * sx) / n }
}

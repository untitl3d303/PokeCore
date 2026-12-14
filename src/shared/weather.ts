// Météo du terrain : numéros du jeu (octet 0x16 de l'en-tête de carte, commande setweather), données lues dans la ROM
// (main/gbaWeather.ts) et petits calculs image par image (teinte, transparence du brouillard, défilement).

export const WEATHER = {
  none: 0,
  sunnyClouds: 1,
  sunny: 2,
  rain: 3,
  snow: 4,
  thunderstorm: 5,
  fogHorizontal: 6,
  volcanicAsh: 7,
  sandstorm: 8,
  fogDiagonal: 9,
  underwater: 10,
  shade: 11,
  drought: 12,
  downpour: 13,
  bubbles: 14
} as const

export interface WeatherEffect {
  gammaTarget: number // cran de teinte visé (0 = aucune ; table gamma[cran - 1])
  stepDelay: number // images entre deux crans quand la météo change sur place
  fog?: {
    png: string // feuille 64×64 du brouillard (palette des sprites météo)
    w: number
    h: number
    sprites: number // nombre de sprites posés (colonnes de w px, rangées de h px)
    eva: number // transparence visée : sprite × eva/16 + décor × evb/16
    evb: number
    step: number // délai du fondu (images)
    tint: number // couleur BGR555 vers laquelle les sprites sont éclaircis
    tintCoef: number // force sur 16
  }
  sand?: WeatherSand // tempête de sable (météo 8)
}

// Tempête de sable : feuille (grand sprite 64×64 puis tourbillon 32×32 dessous), nombre de chacun (main/gbaSandstorm.ts).
export interface WeatherSand {
  png: string
  sprites: number // grands sprites (5 colonnes × 4 rangées : motif répété sur 320×256, comme l'écran GBA qui boucle)
  swirls: number // tourbillons qui montent en spirale
}

export interface WeatherData {
  palTypes: number[] // 32 : 0 aucun effet, 1 normal, 2 alt (16 décors puis 16 sprites)
  gamma: number[][] // 19 × 32 : canal 5 bits -> canal teinté
  altGamma: number[][]
  effects: Record<number, WeatherEffect>
  coordWeather: Record<number, number> // case météo (Émeraude) : déclencheur -> météo
  flash?: number[] // rayons du cercle visible des grottes sombres par niveau (main/gbaFlash.ts, shared/flash.ts)
}

// Envoyé au jeu : données + feuille du brouillard (data URL).
export interface WeatherPayload {
  data: WeatherData
  fog: string | null
  sand?: string | null // feuille de la tempête de sable (data URL)
}

// Météo de la sauvegarde : setweather la change, doweather l'applique, resetweather reprend celle de la carte.
export interface WeatherState {
  map: number // météo de l'en-tête de la carte
  saved: number // météo choisie (setweather), appliquée par doweather
  current: number // météo affichée
}

export const weatherOnMap = (map: number): WeatherState => ({ map, saved: map, current: map })
export const setWeather = (s: WeatherState, n: number): WeatherState => ({ ...s, saved: n })
export const resetWeather = (s: WeatherState): WeatherState => ({ ...s, saved: s.map })
export const doWeather = (s: WeatherState): WeatherState => ({ ...s, current: s.saved })

// Table 32 entrées (canal 5 bits) pour un cran de teinte ; null = aucune teinte.
export function gammaLut(d: WeatherData, step: number, alt = false): number[] | null {
  if (step <= 0) return null
  const t = (alt ? d.altGamma : d.gamma)[step - 1]
  return t && t.some((v, i) => v !== i) ? t : null
}

// Teinte qui avance d'un cran tous les stepDelay images vers la cible (comme le jeu quand la météo change sur place).
export interface GammaAnim {
  index: number
  target: number
  delay: number
  counter: number
}
export function stepGamma(a: GammaAnim): GammaAnim {
  if (a.index === a.target) return a
  const counter = a.counter + 1
  if (counter < a.delay) return { ...a, counter }
  return { ...a, counter: 0, index: a.index + (a.index < a.target ? 1 : -1) }
}

// Transparence du brouillard : un coefficient bouge (eva puis evb, en alternance) tous les delay + 1 images.
export interface BlendAnim {
  eva: number
  evb: number
  targetEva: number
  targetEvb: number
  delay: number
  frame: number
  updates: number
}
export function stepBlend(b: BlendAnim): BlendAnim {
  if (b.eva === b.targetEva && b.evb === b.targetEvb) return b
  const frame = b.frame + 1
  if (frame <= b.delay) return { ...b, frame }
  const updates = b.updates + 1
  const toward = (v: number, t: number): number => (v < t ? v + 1 : v > t ? v - 1 : v)
  return updates & 1
    ? { ...b, frame: 0, updates, eva: toward(b.eva, b.targetEva) }
    : { ...b, frame: 0, updates, evb: toward(b.evb, b.targetEvb) }
}

// Défilement du brouillard : abscisse des sprites = (décalage des sprites - n) & 0xFF, n + 1 toutes les 4 images ;
// le décalage des sprites suit la caméra : le brouillard est fixé au décor et glisse vers la gauche.
export function fogDrift(frames: number): number {
  return Math.floor(frames / 4)
}

// Couleur BGR555 rapprochée d'une cible : canal + ((cible - canal) × coef) >> 4, comme BlendPalette.
export function blend555(c: number, target: number, coef: number): number {
  let out = 0
  for (const s of [0, 5, 10]) {
    const v = (c >> s) & 31
    out |= (v + ((((target >> s) & 31) - v) * coef >> 4)) << s
  }
  return out
}

// Facteur moyen d'une table de teinte (0..1) : la teinte de l'ombre est une multiplication (≈ 13/16).
export function gammaFactor(lut: number[]): number {
  let num = 0
  let den = 0
  lut.forEach((v, i) => {
    num += v * i
    den += i * i
  })
  return den ? num / den : 1
}

// Météo de combat donnée par le terrain (Émeraude / Rouge Feu : même code au début du combat).
export function battleWeatherOf(w: number): 'raindance' | 'sandstorm' | 'sunnyday' | null {
  if (w === WEATHER.rain || w === WEATHER.thunderstorm || w === WEATHER.downpour) return 'raindance'
  if (w === WEATHER.sandstorm) return 'sandstorm'
  if (w === WEATHER.drought) return 'sunnyday'
  return null
}

// Tempête de sable, image par image (code de la météo 8) : décalages 24.8 qui reculent de sin(vague) × 4 en x et
// sin(vague) en y ; la vague avance toutes les 6 images, de 0x20 à 0x5F (elle part de 8). Motif fixé au décor.
export interface SandMotion {
  x: number
  y: number
  wave: number
  counter: number
}
export const SAND_START: SandMotion = { x: 0, y: 0, wave: 8, counter: 0 }
const sine = (i: number): number => Math.round(Math.sin((i & 0xff) * Math.PI / 128) * 256)
export function stepSand(m: SandMotion): SandMotion {
  const s = sine(m.wave)
  let wave = m.wave
  let counter = m.counter + 1
  if (m.counter > 4) {
    wave++
    counter = 0
  }
  if (wave >= 0x60) wave = 0x20
  return { x: m.x - s * 4, y: m.y - s, wave, counter }
}

// Tourbillons (coordonnées de l'écran GBA 240×160, centre du sprite 32×32) : entrée retardée, montée de 1 px par
// image, cercle dont le rayon grandit d'1 px toutes les 9 images ; repart d'en bas (rayon 4) au-dessus de -48.
export interface SwirlState {
  x: number
  y: number
  delay: number
  radius: number
  wave: number
  counter: number
}
export const SWIRL_DELAYS = [0, 120, 80, 160, 40, 0]
export function newSwirls(n: number): SwirlState[] {
  return Array.from({ length: n }, (_, i) => ({ x: i * 48 + 24, y: 208, delay: SWIRL_DELAYS[i] ?? 0, radius: 8, wave: (i * 51) & 0xff, counter: 0 }))
}
export function stepSwirl(s: SwirlState): SwirlState {
  if (s.delay >= 0) return { ...s, delay: s.delay - 1 }
  let y = s.y - 1
  let radius = s.radius
  if (y < -48) {
    y = 160 + 48
    radius = 4
  }
  let counter = s.counter + 1
  if (counter > 8) {
    counter = 0
    radius++
  }
  return { ...s, y, radius, counter, wave: (s.wave + 10) & 0xff }
}
export function swirlOffset(s: SwirlState): { dx: number; dy: number } {
  return { dx: (s.radius * sine(s.wave)) >> 8, dy: (s.radius * sine(s.wave + 0x40)) >> 8 }
}

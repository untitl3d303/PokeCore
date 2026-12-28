// Vol des jeux DS : les images lues dans la ROM et le déroulement, tour par tour (30 par seconde).
// Trajectoires, durées et numéros d'animation viennent de la décompilation (supposé, à comparer à la console).
// Positions rendues : écarts au centre du joueur, en pixels de la console.

/** Image et décalage de son coin par rapport à la position du sprite. */
export interface FlightImg { png: string; x: number; y: number }

export interface FlightStep { pose: number; duration: number; x: number; y: number }

export interface DsFlightArt {
  bird: FlightImg
  hero: FlightImg[] // poses du héros pendant le vol
  anims: FlightStep[][]
  se: number // bruit du départ ; -1 : absent
}

export interface FlightSprite { x: number; y: number; scale: number }

export interface FlightFrame {
  bird?: FlightSprite & { turn: number } // degrés
  hero?: FlightSprite & { anim: number }
  map?: boolean // le joueur de la carte est de nouveau là
  swoosh?: boolean
}

const CENTER = { x: 128, y: 93 } // place du centre du joueur sur l'écran de la console
const rad = Math.PI / 180
const cos = (d: number): number => Math.cos(d * rad)
const sin = (d: number): number => Math.sin(d * rad)
const LIMIT = 300 // garde-fou : aucune étape ne dure plus

/** `reach` agrandit les trajets (vue plus grande que l'écran de la console), pas les durées. */
function place(base: { x: number; y: number }, ox: number, oy: number, reach: number): { x: number; y: number } {
  return { x: base.x - CENTER.x + ox * reach, y: base.y - CENTER.y + oy * reach }
}

/** Départ : l'oiseau sort de la balle, s'envole, revient prendre le héros et l'emporte. */
export function* departure(reach = 1): Generator<FlightFrame> {
  const still = { x: 0, y: 0, scale: 1 }
  let base = { x: 136, y: 88 }
  let angle = 180, param = 0, delta = 2, scale = 0.25, turn = 60
  for (let i = 0; i < LIMIT; i++) {
    param += delta
    if (delta < 16) delta += 4
    const ox = cos(315) * Math.floor(param)
    const oy = sin(Math.floor(angle)) * Math.floor(param)
    if (angle < 270) angle += 4
    scale = Math.min(1, scale + 0.125)
    turn = Math.max(0, turn - 6)
    yield { bird: { ...place(base, ox, oy, reach), scale, turn }, hero: { ...still, anim: 6 } }
    if (base.y + oy < -64) break
  }
  for (let i = 0; i < 20; i++) yield { hero: { ...still, anim: 1 } }
  base = { x: 128, y: 104 }
  angle = 225; param = 192; delta = 32; scale = 1.25; turn = 315
  let hero = 1, hop = 0, jumped = -1, bx = 0, by = 0
  for (let i = 0; i < LIMIT && param > 0; i++) {
    param = Math.max(0, param - delta)
    if (delta > 0.5) delta -= 1.5
    delta = Math.max(1, delta)
    const ox = cos(315) * Math.floor(param)
    const oy = sin(Math.floor(angle)) * Math.floor(param)
    if (angle < 270) angle += 4
    scale = Math.min(1.5, scale + 0.0625)
    turn = Math.min(360, turn + 8)
    if (i === 11) jumped = 0
    if (jumped >= 0 && jumped < 12) hop = -12 * Math.sin((Math.PI / 2) * (++jumped / 12)) // saut sur l'oiseau (courbe à nous)
    hero = Math.min(1.25, hero + 0.03125)
    ;({ x: bx, y: by } = place(base, ox, oy, reach))
    yield { bird: { x: bx, y: by, scale, turn }, hero: { x: 0, y: hop, scale: hero, anim: jumped >= 0 ? 5 : 1 } }
  }
  let lift = hop - by // écart héros / oiseau
  angle = 128; param = 0; delta = 0.5
  for (let i = 0; i < LIMIT; i++) {
    param += delta
    delta = Math.min(16, delta + 1)
    const ox = cos(Math.floor(angle)) * Math.floor(param)
    const oy = sin(128) * Math.floor(param)
    if (angle < 135) angle += 1
    scale = Math.min(2, scale + 0.0625)
    hero = Math.min(2, hero + 0.0625)
    lift -= 1
    const at = place(base, ox, oy, reach)
    yield { bird: { ...at, scale, turn }, hero: { x: at.x, y: at.y + lift, scale: hero, anim: 3 }, swoosh: i === 0 }
    if (base.y + oy >= 240) break
  }
}

/** Arrivée : l'oiseau dépose le héros, repart, puis rentre dans la balle. */
export function* landing(reach = 1): Generator<FlightFrame> {
  let base = { x: 128, y: 111 }
  let angle = 45, param = 192, delta = 32, scale = 2, turn = 350
  let at = { x: 0, y: 0 }
  for (let i = 0; i < LIMIT && param > 0; i++) {
    param = Math.max(0, param - delta)
    if (delta > 0.5) delta -= 1.75
    delta = Math.max(1, delta)
    const ox = cos(45) * Math.floor(param)
    const oy = sin(Math.floor(angle)) * Math.floor(param)
    if (angle < 90) angle += 4
    scale = Math.max(1, scale - 0.25)
    at = place(base, ox, oy, reach)
    yield { bird: { ...at, scale, turn }, hero: { x: at.x, y: at.y - 18, scale, anim: 2 }, swoosh: i === 0 }
  }
  const down = { x: 0, y: 0, scale: 1 }
  angle = 128; param = 0; delta = 1.5
  for (let i = 0; i < LIMIT; i++) {
    param += delta
    delta = Math.min(16, delta + 1)
    const ox = cos(Math.floor(angle)) * Math.floor(param)
    const oy = -sin(128) * Math.floor(param)
    if (angle < 160) angle += 1
    turn += 2
    const hop = i < 4 ? -4 * Math.sin((Math.PI * (i + 1)) / 4) : 0 // petit saut à terre (courbe à nous)
    yield { bird: { ...place(base, ox, oy, reach), scale: 1, turn }, hero: { ...down, y: hop, anim: 4 } }
    if (base.y + oy <= -16) break
  }
  for (let i = 0; i < 20; i++) yield { hero: { ...down, anim: 1 } }
  base = { x: 136, y: 79 }
  param = 128; delta = 2; scale = 1; turn = 0
  for (let i = 0; i < LIMIT && param > 0; i++) {
    param -= delta
    if (delta < 16) delta += 2
    param = Math.max(0, param)
    scale = Math.max(0.25, scale - 0.125)
    turn = Math.min(60, turn + 6)
    yield { bird: { ...place(base, cos(315) * Math.floor(param), sin(315) * Math.floor(param), reach), scale, turn }, hero: { ...down, anim: 6 } }
  }
  for (let i = 1; i <= 16; i++) yield { hero: i < 10 ? { ...down, anim: i < 8 ? 6 : 1 } : undefined, map: i >= 8 }
}

/** Pose montrée après `ticks` tours dans une suite (elle reste sur la dernière). */
export function stepAt(steps: FlightStep[] | undefined, ticks: number): FlightStep | null {
  if (!steps?.length) return null
  let left = ticks
  for (const s of steps) {
    if (left < s.duration) return s
    left -= s.duration
  }
  return steps[steps.length - 1]
}

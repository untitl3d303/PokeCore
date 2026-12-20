// Geysers et trous de l'arène de Vermilava (Émeraude) : images lues dans la ROM (main/gbaLavaFx.ts, cache lavafx.json) et
// déroulé image par image (60 par seconde) des deux départs, d'après la logique du jeu :
// - case geyser (étage du dessous) : l'écran tremble, un nuage éclate sous les pieds, le joueur monte hors de l'écran en
//   accélérant, fondu au noir ;
// - case trou (rez-de-chaussée) : le joueur piétine sur place, un nuage l'engloutit, fondu au noir.
export interface LavaSheet {
  png: string // fichier de la planche (frames × 16 px de large, 16 de haut)
  frames: number // images de la planche
  anim: { img: number; wait: number }[] // animation du gabarit : numéro d'image + durée (en images d'écran)
}
export interface LavaFxMeta {
  puff: LavaSheet // nuage de cendre (trou, arrivée)
  launch: LavaSheet // jaillissement du geyser
}

// Comportements de case (numéros d'Émeraude, vérifiés sur les cartes des deux ROM) : sortie du sous-sol, sortie du rez-de-chaussée.
export const LAVA_GEYSER = 41
export const LAVA_HOLE = 104

export const animLength = (s: LavaSheet): number => s.anim.reduce((n, a) => n + a.wait, 0)
// Image de la planche à l'image d'écran t de l'animation (null = animation finie).
export function animFrame(s: LavaSheet, t: number): number | null {
  let left = t
  for (const a of s.anim) {
    if (left < a.wait) return a.img
    left -= a.wait
  }
  return null
}

export interface LavaState {
  camY: number // décalage vertical de la vue (pixels de la console)
  playerDy: number // décalage vertical du joueur (négatif = vers le haut)
  playerHidden: boolean
  fx: number | null // image du nuage (planche `puff` ou `launch`)
  stamp: boolean // le joueur piétine (trou)
  done: boolean // le décor peut se fondre au noir
}

const SHAKE = 8 // images de tremblement avant le jaillissement
const STOMPS = 5 // piétinements avant le nuage (trou)
const STOMP_FRAMES = 8

// Géyser : t = image écoulée ; `reach` = hauteur (pixels) à franchir pour sortir de l'écran par le haut.
export function geyserState(meta: LavaFxMeta, t: number, reach: number): LavaState {
  const s: LavaState = { camY: 0, playerDy: 0, playerHidden: false, fx: null, stamp: false, done: false }
  if (t < SHAKE) {
    s.camY = t % 2 === 0 ? 1 : -1
    return s
  }
  const r = t - SHAKE // images depuis le jaillissement
  s.fx = animFrame(meta.launch, r)
  // la vue tremble de plus en plus puis se calme (amplitude 1, 2, 4 puis décroissance)
  const amp = r < 12 ? 1 : r < 24 ? 2 : r < 36 ? 4 : r < 44 ? 2 : r < 52 ? 1 : 0
  s.camY = r % 2 === 0 ? amp : -amp
  // montée : démarre 6 images après le jaillissement, vitesse 1, 2, ... 8 pixels par image
  let dy = 0
  for (let i = 0; i < r - 6; i++) {
    dy -= Math.min(8, i + 1)
    if (-dy >= reach) break
  }
  s.playerDy = Math.max(-reach, dy)
  s.done = -s.playerDy >= reach && amp === 0
  return s
}

// Trou : t = image écoulée.
export function holeState(meta: LavaFxMeta, t: number): LavaState {
  const s: LavaState = { camY: 0, playerDy: 0, playerHidden: false, fx: null, stamp: false, done: false }
  const stomp = STOMPS * STOMP_FRAMES
  if (t < stomp) {
    s.stamp = true
    return s
  }
  const r = t - stomp
  s.fx = animFrame(meta.puff, r)
  // le joueur disparaît quand le nuage atteint sa 3e image (ligne ANIMCMD n° 2 du jeu)
  s.playerHidden = r >= (meta.puff.anim[0]?.wait ?? 6) * 2
  s.done = s.fx === null
  return s
}

// Durée maximale d'une scène (garde-fou : les commandes sont toujours rendues).
export const LAVA_MAX_FRAMES = 240

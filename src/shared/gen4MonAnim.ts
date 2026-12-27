// Animation d'entrée des créatures en combat (4e génération DS) : un petit programme par animation
// (mots de 32 bits) qui déplace, étire, tourne et teinte l'image, plus une table des 2 images avec
// leurs durées. Moteur pur : il rend l'état de l'image à chaque image d'écran (un tour du jeu : 30 par seconde).
import { ATTR, Stop, newMachine } from './gen4MonAnimMachine'
import { command } from './gen4MonAnimOps'

/** Entrée de la table des images : `sprite` 0 ou 1 ; -1 = fin ; -2 et moins = boucle. */
export interface MonFrameStep {
  sprite: number
  delay: number
  /** Décalage horizontal pendant cette étape. */
  x: number
}

export interface MonAnimInput {
  script: number[]
  /** Attente avant le début du programme. */
  startDelay: number
  frames: MonFrameStep[]
}

export interface MonAnimStep {
  /** Image à montrer (0 ou 1). */
  frame: number
  /** Décalage du centre de l'image, en pixels DS (y vers le bas). */
  x: number
  y: number
  scaleX: number
  scaleY: number
  /** Degrés, sens des aiguilles d'une montre. */
  rotation: number
  /** Centre de rotation, relatif au centre de l'image. */
  pivotX: number
  pivotY: number
  flipX: boolean
  flipY: boolean
  visible: boolean
  /** Couleur mélangée à l'image ; `amount` de 0 à 1. */
  tint: { color: string; amount: number } | null
}

export interface MonAnimResult {
  steps: MonAnimStep[]
  /** Ce que le moteur ne sait pas faire ; non vide = animation arrêtée à cet endroit. */
  unknown: string[]
}

const MAX_TICKS = 900
const MAX_COMMANDS = 256

export function runMonAnim(input: MonAnimInput): MonAnimResult {
  const m = newMachine(input)
  const { sprite, fade } = m
  const unknown: string[] = []

  // Table des images.
  const at = (i: number): MonFrameStep => input.frames[i] ?? { sprite: -1, delay: 0, x: 0 }
  const loops = new Array<number>(input.frames.length + 1).fill(0)
  let step = 0
  let shown = Math.max(0, at(0).sprite)
  let delay = at(0).delay
  let frameX = 0
  let playing = at(0).sprite >= 0

  const tickFrames = (): void => {
    if (!playing) return
    if (delay > 0) {
      delay--
      return
    }
    step++
    for (let guard = 0; at(step).sprite < -1 && guard < 1000; guard++) {
      loops[step]++
      if (at(step).delay === 0 || at(step).delay === loops[step]) {
        loops[step] = 0
        step++
      } else step = -at(step).sprite - 2
    }
    if (at(step).sprite < 0) {
      shown = 0
      frameX = 0
      playing = false
      return
    }
    shown = at(step).sprite
    delay = at(step).delay
    frameX = at(step).x
  }

  const runScript = (): void => {
    m.runTransforms()
    if (m.waitTransform) {
      m.applyTranslation()
      m.applyShape()
      return
    }
    if (m.waitFade) {
      if (fade.active) return
      m.waitFade = false
    }
    for (let n = 0; n < MAX_COMMANDS; n++) {
      const wait = command(m)
      if (m.ended) return
      m.pc++
      if (wait) return
      if (m.waitTransform) {
        m.applyTranslation()
        m.applyShape()
        return
      }
    }
    throw new Stop('programme sans attente')
  }

  const tickFade = (): void => {
    if (!fade.active) return
    if (fade.count > 0) {
      fade.count--
      return
    }
    fade.count = fade.delay
    fade.shown = fade.level
    if (fade.level === fade.target) fade.active = false
    else fade.level += fade.level > fade.target ? -1 : 1
  }

  const channel = (c: number): string => (((c & 31) << 3) | ((c & 31) >> 2)).toString(16).padStart(2, '0')
  const snapshot = (): MonAnimStep => ({
    frame: shown,
    x: sprite[ATTR.x] + sprite[ATTR.xOffset] + frameX,
    y: sprite[ATTR.y] + sprite[ATTR.yOffset],
    scaleX: sprite[ATTR.scaleX] / 256,
    scaleY: sprite[ATTR.scaleY] / 256,
    rotation: ((sprite[ATTR.rotation] & 0xffff) * 360) / 0x10000,
    pivotX: sprite[ATTR.pivotX],
    pivotY: sprite[ATTR.pivotY],
    flipX: !!sprite[ATTR.flipX],
    flipY: !!sprite[ATTR.flipY],
    visible: !sprite[ATTR.hide] && !sprite[ATTR.hide2],
    tint: fade.shown ? { color: `#${channel(fade.color)}${channel(fade.color >> 5)}${channel(fade.color >> 10)}`, amount: fade.shown / 16 } : null
  })

  const steps: MonAnimStep[] = []
  try {
    for (let tick = 0; tick < MAX_TICKS && (!m.ended || playing || fade.active); tick++) {
      if (!m.ended) {
        if (m.startDelay > 0) m.startDelay--
        else runScript()
      }
      tickFade()
      tickFrames()
      steps.push(snapshot())
    }
    if (!m.ended) unknown.push('programme trop long')
  } catch (e) {
    if (!(e instanceof Stop)) throw e
    unknown.push(e.message)
  }
  return { steps, unknown }
}

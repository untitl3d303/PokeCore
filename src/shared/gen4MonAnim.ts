// Animation d'entrée des créatures en combat (4e génération DS) : un petit programme par animation
// (mots de 32 bits) qui déplace, étire, tourne et teinte l'image, plus une table des 2 images avec
// leurs durées. Moteur pur : il rend l'état de l'image à chaque image d'écran (60 par seconde).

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

// Numéros des attributs d'image que les programmes modifient.
const ATTR = { x: 0, y: 1, xOffset: 3, yOffset: 4, hide: 6, rotation: 9, pivotX: 10, pivotY: 11, scaleX: 12, scaleY: 13, flipX: 35, flipY: 36, hide2: 37 }

const fxSin = (turn: number): number => Math.round(Math.sin((((turn & 0xffff) >> 4) * Math.PI) / 2048) * 4096)
const fxCos = (turn: number): number => fxSin(turn + 0x4000)
const whole = (v: number): number => Math.floor(v / 4096)

interface Transform {
  kind: number // 0 courbe, 1 courbe répartie, 2 linéaire, 3 linéaire répartie, 4 linéaire bornée
  calc: number
  wait: number
  v: number[]
  value: number
  original: number
  target: 'offsetX' | 'offsetY' | 'scaleX' | 'scaleY' | 'rotationZ'
  active: boolean
}
const TARGETS = ['offsetX', 'offsetY', 'scaleX', 'scaleY', 'rotationZ'] as const
const PARAMS = [6, 6, 4, 3, 4]

class Stop extends Error {}

export function runMonAnim(input: MonAnimInput): MonAnimResult {
  const code = input.script
  const unknown: string[] = []
  const vars = new Array<number>(8).fill(0)
  const moves = { translateX: 0, translateY: 0, offsetX: 0, offsetY: 0, scaleX: 0, scaleY: 0, rotationZ: 0 }
  const sprite: Record<number, number> = {}
  for (const k of Object.values(ATTR)) sprite[k] = 0
  sprite[ATTR.scaleX] = 256
  sprite[ATTR.scaleY] = 256
  const transforms: Transform[] = []
  const fade = { active: false, level: 0, target: 0, delay: 0, count: 0, color: 0, shown: 0 }
  let pc = 0
  let startDelay = input.startDelay
  let loop: { at: number; max: number; count: number } | null = null
  let ended = false
  let waitTransform = false
  let waitFade = false
  let yNorm = 28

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

  const word = (): number => {
    if (pc + 1 >= code.length) throw new Stop('fin du programme sans ordre de fin')
    return code[++pc] | 0
  }
  const index = (): number => {
    const i = word()
    if (i < 0 || i >= 8) throw new Stop(`variable ${i}`)
    return i
  }
  // Valeur écrite en dur (type 18 ou 20) ou lue dans une variable (19 ou 21).
  const operand = (type: number, value = 18): number => {
    if (type === value) return word()
    if (type === value + 1) return vars[index()]
    throw new Stop(`type de valeur ${type}`)
  }
  const setAttr = (attr: number, value: number, add: boolean): void => {
    // Les positions sont relatives à la place de départ : seul l'ajout a un sens.
    if (!(attr in sprite) || (!add && (attr === ATTR.x || attr === ATTR.y))) throw new Stop(`attribut ${attr} (${add ? 'ajout' : 'valeur'})`)
    sprite[attr] = add ? sprite[attr] + value : value
  }
  const applyTranslation = (): void => {
    sprite[ATTR.x] = moves.translateX + moves.offsetX
    sprite[ATTR.y] = moves.translateY + moves.offsetY
  }
  const applyShape = (): void => {
    sprite[ATTR.scaleX] = 256 + moves.scaleX
    sprite[ATTR.scaleY] = 256 + moves.scaleY
    sprite[ATTR.rotation] = moves.rotationZ & 0xffff
    // Garde les pieds au sol quand l'image s'écrase ou s'étire.
    if ((yNorm === 27 && moves.scaleY < 0) || (yNorm === 29 && moves.scaleY !== 0)) sprite[ATTR.y] += Math.trunc(-moves.scaleY / 8)
  }

  const runTransform = (t: Transform): void => {
    const v = t.v
    if (t.kind <= 1) {
      const angle = (t.kind === 0 ? v[3] * (v[6] + 1) : Math.trunc((v[3] * (v[6] + 1)) / v[5])) + v[4]
      const wave = v[0] - 30
      if (wave < 0 || wave > 3) throw new Stop(`courbe ${v[0]}`)
      t.value = whole((wave & 1 ? fxCos(angle) : fxSin(angle)) * v[2]) * (wave > 1 ? -1 : 1)
    } else if (t.kind === 3) t.value = Math.trunc(((v[3] + 1) * v[1]) / v[2])
    else {
      const distance = v[1] + v[2] * v[4]
      t.value += distance
      if (t.kind === 4) {
        const reached = t.calc === 25 ? t.original + t.value : t.value
        if (distance < 0 ? reached <= v[3] : reached >= v[3]) {
          t.value += v[3] - reached
          t.active = false
        }
      }
    }
    if (t.calc === 24) moves[t.target] = t.value
    else if (t.calc === 25) moves[t.target] = t.original + t.value
    else if (t.calc === 26) moves[t.target] += t.value
    else throw new Stop(`calcul ${t.calc}`)
    if (t.kind <= 1) t.active = ++v[6] < v[5]
    else if (t.kind === 2) t.active = ++v[4] < v[3]
    else if (t.kind === 3) t.active = ++v[3] < v[2]
    else v[4]++
  }

  const newTransform = (kind: number): void => {
    const calc = word()
    const wait = word() & 0xff
    const v = new Array<number>(8).fill(0)
    for (let i = 0; i < PARAMS[kind]; i++) v[i] = word()
    const target = TARGETS[v[kind <= 1 ? 1 : 0] - 35]
    if (!target) throw new Stop('cible de transformation')
    const live = transforms.filter((t) => t.active)
    if (live.length >= 4) throw new Stop('plus de 4 transformations à la fois')
    const t: Transform = { kind, calc, wait, v, value: 0, original: moves[target], target, active: true }
    transforms.push(t)
    if (t.wait === 0) runTransform(t)
    else t.wait--
  }

  // Exécute l'ordre en `pc` ; vrai = attendre l'image suivante.
  const command = (): boolean => {
    const op = code[pc]
    switch (op) {
      case 0: // fin : retour à la place de départ
        sprite[ATTR.x] = sprite[ATTR.y] = sprite[ATTR.rotation] = sprite[ATTR.pivotX] = 0
        sprite[ATTR.scaleX] = sprite[ATTR.scaleY] = 256
        ended = true
        return true
      case 1:
        return true
      case 2:
        sprite[ATTR.x] = sprite[ATTR.y] = sprite[ATTR.rotation] = sprite[ATTR.pivotX] = 0
        sprite[ATTR.scaleX] = sprite[ATTR.scaleY] = 256
        return false
      case 3: {
        const type = word()
        const a = vars[index()]
        const b = operand(type, 20)
        const condition = word()
        const type2 = word()
        const dest = index()
        // Variante « variable » : la destination est la première des deux.
        const value = type2 === 20 ? word() : vars[index()]
        const result = a < b ? 15 : a > b ? 16 : 17
        if (result === condition) vars[dest] = value
        return false
      }
      case 4: {
        const d = index()
        vars[d] = word()
        return false
      }
      case 5: {
        const d = index()
        vars[d] = vars[index()]
        return false
      }
      case 6:
      case 7: {
        const d = index()
        const type = word()
        const a = vars[index()]
        const b = operand(type)
        vars[d] = op === 6 ? (a + b) | 0 : Math.imul(a, b)
        return false
      }
      case 8:
      case 9:
      case 10: {
        const d = index()
        const t1 = word()
        const t2 = word()
        const a = operand(t1)
        const b = operand(t2)
        if (op !== 8 && b === 0) throw new Stop('division par zéro')
        vars[d] = op === 8 ? (a - b) | 0 : op === 9 ? Math.trunc(a / b) : a % b
        return false
      }
      case 11: {
        const count = word()
        loop = { at: pc, max: count, count: 0 }
        return false
      }
      case 12:
        if (!loop) throw new Stop('fin de boucle sans boucle')
        if (++loop.count >= loop.max) loop = null
        else pc = loop.at
        return false
      case 13:
      case 14: {
        const attr = word()
        setAttr(attr, vars[index()], op === 14)
        return false
      }
      case 15: {
        const attr = word()
        const value = operand(word(), 20)
        const how = word()
        if (how !== 22 && how !== 23) throw new Stop(`mise à jour ${how}`)
        setAttr(attr, value, how === 23)
        return false
      }
      case 16:
      case 17: {
        const d = index()
        const angle = vars[index()]
        const amplitude = operand(word(), 20)
        const phase = operand(word(), 20)
        const turn = (angle + phase) % 0x10000
        vars[d] = whole((op === 16 ? fxSin(turn) : fxCos(turn)) * amplitude)
        return false
      }
      case 18:
      case 19: {
        const value = vars[index()]
        const axis = word()
        if (axis !== 8 && axis !== 9) throw new Stop(`axe ${axis}`)
        const key = axis === 8 ? 'translateX' : 'translateY'
        moves[key] = op === 18 ? value : moves[key] + value
        return false
      }
      case 20: {
        const key = (['translateX', 'translateY', 'offsetX', 'offsetY', 'scaleX', 'scaleY', 'rotationZ'] as const)[word() - 8]
        if (!key) throw new Stop('valeur inconnue')
        const value = operand(word(), 20)
        const how = word()
        if (how !== 22 && how !== 23) throw new Stop(`mise à jour ${how}`)
        moves[key] = how === 22 ? value : moves[key] + value
        return false
      }
      case 21:
        applyTranslation()
        return false
      case 22:
        applyShape()
        return false
      case 23: {
        const value = vars[index()]
        const axis = word()
        if (axis < 8 || axis > 11) throw new Stop(`axe ${axis}`)
        moves[axis & 1 ? 'offsetY' : 'offsetX'] = value
        return false
      }
      case 24:
        waitTransform = true
        return false
      case 25:
        yNorm = word()
        return false
      case 26:
      case 27:
      case 28:
      case 29:
      case 30:
        newTransform(op - 26)
        return false
      case 31:
        startDelay = word()
        return true
      case 32:
        fade.level = word()
        fade.target = word()
        fade.delay = word()
        fade.color = word()
        fade.count = 0
        fade.active = true
        return false
      case 33:
        if (fade.active) waitFade = true
        return fade.active
      default:
        throw new Stop(`ordre ${op}`)
    }
  }

  const runScript = (): void => {
    let idle = 0
    for (let i = 0; i < 4; i++) {
      const t = transforms[i]
      if (!t?.active) idle++
      else if (t.wait === 0) runTransform(t)
      else t.wait--
    }
    if (idle === 4) waitTransform = false
    // Les transformations finies libèrent leur place.
    for (let i = transforms.length - 1; i >= 0; i--) if (!transforms[i].active) transforms.splice(i, 1)
    if (waitTransform) {
      applyTranslation()
      applyShape()
      return
    }
    if (waitFade) {
      if (fade.active) return
      waitFade = false
    }
    for (let n = 0; n < MAX_COMMANDS; n++) {
      const wait = command()
      if (ended) return
      pc++
      if (wait) return
      if (waitTransform) {
        applyTranslation()
        applyShape()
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
    for (let tick = 0; tick < MAX_TICKS && (!ended || playing || fade.active); tick++) {
      if (!ended) {
        if (startDelay > 0) startDelay--
        else runScript()
      }
      tickFade()
      tickFrames()
      steps.push(snapshot())
    }
    if (!ended) unknown.push('programme trop long')
  } catch (e) {
    if (!(e instanceof Stop)) throw e
    unknown.push(e.message)
  }
  return { steps, unknown }
}

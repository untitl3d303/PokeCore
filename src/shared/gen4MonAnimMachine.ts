// État d'un programme d'animation d'entrée : variables, attributs de l'image, teinte et transformations.
import type { MonAnimInput } from './gen4MonAnim'

const MAX_TRANSFORMS = 4

// Numéros des attributs d'image que les programmes modifient.
export const ATTR = { x: 0, y: 1, xOffset: 3, yOffset: 4, hide: 6, rotation: 9, pivotX: 10, pivotY: 11, scaleX: 12, scaleY: 13, flipX: 35, flipY: 36, hide2: 37 }

export const fxSin = (turn: number): number => Math.round(Math.sin((((turn & 0xffff) >> 4) * Math.PI) / 2048) * 4096)
export const fxCos = (turn: number): number => fxSin(turn + 0x4000)
export const whole = (v: number): number => Math.floor(v / 4096)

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


/** Arrêt propre : le moteur ne sait pas faire ce que demande le programme. */
export class Stop extends Error {}

export type Machine = ReturnType<typeof newMachine>

export function newMachine(input: MonAnimInput) {
  const code = input.script
  const vars = new Array<number>(8).fill(0)
  const moves = { translateX: 0, translateY: 0, offsetX: 0, offsetY: 0, scaleX: 0, scaleY: 0, rotationZ: 0 }
  const sprite: Record<number, number> = {}
  for (const k of Object.values(ATTR)) sprite[k] = 0
  sprite[ATTR.scaleX] = 256
  sprite[ATTR.scaleY] = 256
  const transforms: Transform[] = []
  const m = {
    code,
    vars,
    moves,
    sprite,
    transforms,
    fade: { active: false, level: 0, target: 0, delay: 0, count: 0, color: 0, shown: 0 },
    pc: 0,
    startDelay: input.startDelay,
    loop: null as { at: number; max: number; count: number } | null,
    ended: false,
    waitTransform: false,
    waitFade: false,
    yNorm: 28,
    word,
    index,
    operand,
    setAttr,
    applyTranslation,
    applyShape,
    newTransform,
    runTransforms
  }

  function word(): number {
    if (m.pc + 1 >= code.length) throw new Stop('fin du programme sans ordre de fin')
    return code[++m.pc] | 0
  }
  function index(): number {
    const i = word()
    if (i < 0 || i >= 8) throw new Stop(`variable ${i}`)
    return i
  }
  // Valeur écrite en dur (type 18 ou 20) ou lue dans une variable (19 ou 21).
  function operand(type: number, value = 18): number {
    if (type === value) return word()
    if (type === value + 1) return vars[index()]
    throw new Stop(`type de valeur ${type}`)
  }
  function setAttr(attr: number, value: number, add: boolean): void {
    // Les positions sont relatives à la place de départ : seul l'ajout a un sens.
    if (!(attr in sprite) || (!add && (attr === ATTR.x || attr === ATTR.y))) throw new Stop(`attribut ${attr} (${add ? 'ajout' : 'valeur'})`)
    sprite[attr] = add ? sprite[attr] + value : value
  }
  function applyTranslation(): void {
    sprite[ATTR.x] = moves.translateX + moves.offsetX
    sprite[ATTR.y] = moves.translateY + moves.offsetY
  }
  function applyShape(): void {
    sprite[ATTR.scaleX] = 256 + moves.scaleX
    sprite[ATTR.scaleY] = 256 + moves.scaleY
    sprite[ATTR.rotation] = moves.rotationZ & 0xffff
    // Garde les pieds au sol quand l'image s'écrase ou s'étire.
    if ((m.yNorm === 27 && moves.scaleY < 0) || (m.yNorm === 29 && moves.scaleY !== 0)) sprite[ATTR.y] += Math.trunc(-moves.scaleY / 8)
  }

  function runTransform(t: Transform): void {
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

  function newTransform(kind: number): void {
    const calc = word()
    const wait = word() & 0xff
    const v = new Array<number>(8).fill(0)
    for (let i = 0; i < PARAMS[kind]; i++) v[i] = word()
    const target = TARGETS[v[kind <= 1 ? 1 : 0] - 35]
    if (!target) throw new Stop('cible de transformation')
    const live = transforms.filter((t) => t.active)
    if (live.length >= MAX_TRANSFORMS) throw new Stop('plus de 4 transformations à la fois')
    const t: Transform = { kind, calc, wait, v, value: 0, original: moves[target], target, active: true }
    transforms.push(t)
    if (t.wait === 0) runTransform(t)
    else t.wait--
  }

  /** Une image : avance les transformations et libère les places des finies. */
  function runTransforms(): void {
    let idle = 0
    for (let i = 0; i < MAX_TRANSFORMS; i++) {
      const t = transforms[i]
      if (!t?.active) idle++
      else if (t.wait === 0) runTransform(t)
      else t.wait--
    }
    if (idle === MAX_TRANSFORMS) m.waitTransform = false
    for (let i = transforms.length - 1; i >= 0; i--) if (!transforms[i].active) transforms.splice(i, 1)
  }

  return m
}

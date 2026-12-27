// Machine d'effets des combats DS (Blanc 2) : joue un script d'animation image par image, comme le jeu
// (logique pure). Une commande par image, sauf après SetYield 0 (enchaînées jusqu'à une attente) ;
// Wait attend la caméra, les monstres, les particules, les fondus... selon son genre.
// Les commandes qui touchent l'écran sont dans vmCommands.ts.
import { FIRST_EFFECT, OP } from './commands'
import { decodeEffectScript, type EffectCmd, type EffectScript } from './script'
import { VmCamera } from './vmCamera'
import { runCommand } from './vmCommands'
import { VmParticles } from './vmEmitters'
import { VmMons } from './vmMons'
import { NONE, type Scene, type DsStyle } from './vmPlace'
import { VmScreen } from './vmScreen'

/** Fichiers de la ROM DS, lus à la demande. */
export interface VmFiles {
  script: (n: number) => Uint8Array | null // attaque (< 0x231) ou effet général
  particles: (n: number) => Uint8Array | null // a/0/0/6
  palAnim?: (n: number) => Uint8Array | null // a/2/3/1 décompressé
}

/** Ce que le combat dit à la machine (variables des scripts comprises). */
export interface VmBattle {
  style: DsStyle // simple, double, triple, rotatif
  present: number[] // positions occupées (0-1 en simple, 2-5 en double)
  attacker: number
  defender: number // NONE : attaque de zone ou sans cible
  moveTarget: number // cible de l'attaque (TARGET)
  variant?: number // var 10 (ex. : tour de charge)
  param2?: number // var 11
  shakes?: number // var 12 (balle)
  caught?: boolean // var 13
  critical?: boolean // var 14
  item?: number // var 15
  ball?: number // balle de l'attaquant (fichiers de particules des balles)
  shiny?: (pos: number) => boolean
  weight?: (pos: number) => number
}

interface Frame {
  script: EffectScript
  ip: number
  attacker: number
  defender: number
  value: number
}

const WRITABLE = new Set([9, 10, 11, 12, 13, 14, 15, 53, 54, 55, 56])

export class DsEffectVm {
  readonly camera = new VmCamera()
  readonly mons: VmMons
  readonly parts: VmParticles
  readonly screen = new VmScreen()
  scene: Scene
  script: EffectScript | null = null
  ip = 0
  value = 0
  ret = true // false après SetYield 0 : les commandes s'enchaînent
  native: (() => boolean) | null = null
  stopped = true
  frame = 0
  depth = true // monstres en perspective (sinon « à plat »)
  camDepth = true // mode choisi par la commande 4, appliqué à chaque mouvement de caméra
  cameraReset = false
  cameraSaved: { pos: [number, number, number]; target: [number, number, number] } | null = null
  monsScaled = false
  ballSource = 9
  sideTasks: { side: number; done: Set<number> }[] = []
  readonly unknown = new Set<number>() // commandes rencontrées mais pas encore jouées
  private stack: Frame[] = []
  private readonly vars = new Map<number, number>()

  constructor(
    readonly files: VmFiles,
    readonly battle: VmBattle
  ) {
    this.mons = new VmMons(battle.present, battle.style)
    this.camera.rest(battle.style)
    this.parts = new VmParticles(files.particles, () => this.camera.view())
    this.scene = {
      style: battle.style, attacker: battle.attacker, defender: battle.defender, moveTarget: battle.moveTarget, move: 0,
      isEffect: false, exists: (p) => this.mons.exists(p)
    }
    const v = this.vars
    v.set(9, battle.moveTarget).set(10, battle.variant ?? 0).set(11, battle.param2 ?? 0).set(12, battle.shakes ?? 0)
    v.set(13, battle.caught ? 1 : 0).set(14, battle.critical ? 1 : 0).set(15, battle.item ?? 0)
    for (const k of [53, 54, 55, 56]) v.set(k, 0)
  }

  /** Lance l'animation n (attaque ou effet) ; faux si le script n'existe pas. */
  start(n: number, variant = 0): boolean {
    const b = this.files.script(n)
    if (!b) return false
    this.script = decodeEffectScript(b, variant)
    this.ip = this.script.start
    this.scene.move = n
    this.scene.isEffect = n >= FIRST_EFFECT
    this.stopped = false
    return true
  }

  get done(): boolean {
    return this.stopped
  }

  /** Une image du jeu : la machine, puis tout ce qui bouge tout seul. */
  step(): void {
    this.run()
    this.mons.update()
    this.runSideTasks()
    this.screen.update()
    this.camera.update()
    this.parts.update()
    this.frame++
  }

  private run(): void {
    if (this.stopped) return
    if (this.native) {
      if (this.native()) this.native = null
      return
    }
    for (let guard = 0; guard < 10000; guard++) {
      const c = this.script?.code[this.ip]
      if (!c) {
        this.stopped = true
        return
      }
      this.ip++
      if (this.exec(c)) return
      if (this.stopped) return
    }
    throw new Error('machine d effets : boucle sans fin')
  }

  /** Saut vers la commande visée (indice dans la liste du script). */
  jump(c: EffectCmd): void {
    if (c.to === undefined) this.stopped = true
    else this.ip = c.to
  }

  private load(n: number): EffectScript | null {
    const b = this.files.script(n)
    return b ? decodeEffectScript(b, 0) : null
  }

  private exec(c: EffectCmd): boolean {
    const a = c.args
    const s = this.scene
    switch (c.op) {
      case OP.wait:
        this.waitFor(a[0])
        this.ret = true
        return true
      case OP.waitFrames: {
        let left = a[0]
        this.native = () => --left <= 0
        this.ret = true
        return true
      }
      case 58: // SetYield
        this.ret = a[0] !== 0
        return this.ret
      case OP.ifVarConst:
        if (compare(this.variable(a[0]), a[1], a[2])) this.jump(c)
        return this.ret
      case OP.ifVarVar:
        if (compare(this.variable(a[0]), a[1], this.variable(a[2]))) this.jump(c)
        return this.ret
      case OP.ifMonExists:
        if (Number(this.mons.exists(a[0])) === a[1]) this.jump(c)
        return this.ret
      case 62: // SetValue
        this.value = a[0]
        return this.ret
      case 63: // LoadVar
        this.value = this.variable(a[0])
        return this.ret
      case 64: // SetVar
        this.setVar(a[0], a[1])
        return this.ret
      case OP.call: {
        const sc = this.load(a[0])
        if (!sc || this.stack.length >= 16) return this.ret
        this.stack.push({ script: this.script!, ip: this.ip, attacker: s.attacker, defender: s.defender, value: this.value })
        if (a[1] !== 14) s.attacker = a[1]
        if (a[2] !== 16) s.defender = a[2]
        this.value = 0
        this.script = sc
        this.ip = sc.start
        return this.ret
      }
      case OP.ret: {
        const f = this.stack.pop()
        if (!f) {
          this.stopped = true
          return true
        }
        Object.assign(s, { attacker: f.attacker, defender: f.defender })
        this.value = f.value
        this.script = f.script
        this.ip = f.ip
        return this.ret
      }
      case OP.jump:
        this.jump(c)
        return this.ret
      case 73: {
        // WaitExternal : le combat relancerait la machine ; ici on reprend tout de suite
        this.native = () => true
        this.ret = true
        return true
      }
      case OP.changeScript: {
        const sc = this.load(a[0])
        if (!sc) return this.ret
        this.script = sc
        this.ip = sc.start
        this.value = 0
        return this.ret
      }
      case OP.end:
        this.end()
        return true
    }
    return runCommand(this, c)
  }

  private end(): void {
    this.parts.clear()
    this.mons.reset()
    this.screen.reset()
    this.stopped = true
  }

  /** Attente « genre » : la machine reprend quand plus rien de ce genre ne bouge. */
  private waitFor(kind: number): void {
    const sc = this.screen
    const fading = (f: { active: boolean } | null): boolean => f?.active ?? false
    const trainers = (): boolean => [8, 9, 10, 11, 12, 13].some((p) => this.mons.busy(p))
    const checks: Record<number, () => boolean> = {
      0: () => this.camera.moving || this.mons.anyBusy() || trainers() || sc.bgMoving || this.parts.busy || fading(sc.stageFade) ||
        fading(sc.fieldFade) || fading(sc.bgPalFade) || sc.windowBusy || sc.palAnim !== null || sc.waving,
      1: () => this.camera.moving,
      2: () => this.parts.busy,
      3: () => this.mons.anyBusy(),
      4: trainers,
      5: () => sc.bgMoving,
      6: () => fading(sc.stageFade),
      7: () => fading(sc.fieldFade),
      8: () => fading(sc.stageFade) || fading(sc.fieldFade),
      9: () => fading(sc.bgPalFade),
      16: () => sc.crying,
      17: () => sc.windowBusy,
      18: () => sc.palAnim !== null,
      19: () => sc.waving
    }
    const busy = checks[kind] ?? (kind >= 10 && kind <= 15 ? () => sc.sePending : () => false)
    this.native = () => {
      if (busy()) return false
      if (kind === 1 && this.cameraReset) (this.cameraReset = false), (this.depth = false)
      return true
    }
  }

  private runSideTasks(): void {
    this.sideTasks = this.sideTasks.filter((t) => {
      for (let p = t.side ? 1 : 0; p <= 7; p += 2) {
        if (t.done.has(p)) continue
        const m = this.mons.get(p)
        if (!m) t.done.add(p)
        else if (!this.mons.busy(p)) (m.pause = 0), (m.noShadow = false), t.done.add(p)
      }
      return t.done.size < 4
    })
  }

  setVar(id: number, v: number): void {
    if (WRITABLE.has(id)) this.vars.set(id, v)
  }

  /** Variables des scripts (GetVariable). */
  variable(id: number): number {
    const b = this.battle
    const s = this.scene
    const flag = (f: ((p: number) => boolean) | undefined, p: number): number => (f && p !== NONE && f(p) ? 1 : 0)
    if (id >= 0 && id <= 7) return b.weight?.(id) ?? 0
    if (id === 8) return b.weight?.(s.attacker) ?? 0
    if (this.vars.has(id)) return this.vars.get(id)!
    if (id === 16) return this.value
    if (id === 17) return s.attacker
    if (id === 18) return this.mons.get(s.attacker)?.hidden ? 1 : 0
    if (id === 19) return s.attacker & 1
    if (id >= 20 && id <= 27) return flag(b.shiny, id - 20)
    if (id === 28) return flag(b.shiny, s.attacker)
    if (id === 38) return 0 // combat multi
    if (id === 39) return b.style
    if (id === 57) return s.defender
    return 0 // ne rebondit pas, dresseurs, cellules figées, monstres de N, célèbres : jamais ici
  }
}

/** Comparaisons des If : 0 ==, 1 !=, 2 <, 3 >, 4 <=, 5 >=. */
export function compare(a: number, cond: number, b: number): boolean {
  a |= 0
  b |= 0
  return [a === b, a !== b, a < b, a > b, a <= b, a >= b][cond] ?? false
}

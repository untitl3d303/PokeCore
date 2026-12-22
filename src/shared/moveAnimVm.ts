import type { AnimEngine } from './animEngine'
import type { AffineFrame, AnimCmd, AnimFrame, MoveAnimData, SpriteTemplate } from './moveAnimTypes'
import { runCmd } from './animMons'

// Moteur d'animations d'attaques : exécute les scripts lus dans la ROM, image par image (60 par seconde).
// Les comportements des sprites (fonctions compilées du jeu) sont réécrits dans moveAnimBehaviors.ts.

export interface Point {
  x: number
  y: number
}

export interface AnimContext {
  attacker: 0 | 1 // 0 = joueur, 1 = adversaire
  target: 0 | 1
  statusAnim?: boolean // animation de statut (Poison, Sommeil...) : son placé du côté du monstre touché
  animArg?: number // argument de l'animation générale (ex. type de changement de stats, voir battleAnims.ts)
  center: (side: 0 | 1) => Point // centre du sprite du monstre (pixels de la scène 240x112)
  sound?: (se: number, pan: number) => void // effet sonore de la ROM ; pan de -1 (gauche) à 1 (droite)
  stopSound?: () => void
  cry?: (side: 0 | 1, mode: number) => void // cri du monstre de ce côté (mode du jeu : 0 normal, autre = cri modifié)
}

// Son en attente (commandes waitplaysewithpan / loopsewithpan du script).
interface PendingSe {
  wait: number
  se: number
  pan: number
  left: number
  every: number
}

export interface AnimSprite {
  id: number
  tpl: SpriteTemplate
  x: number
  y: number
  x2: number
  y2: number
  priority: number
  data: number[]
  dead: boolean
  anim: AnimPlayer
  affine: AffinePlayer
  update: ((s: AnimSprite, vm: MoveAnimVm) => void) | null
  age?: number
  posSig?: string
  posAge?: number
  ram?: number // adresse du sprite dans la mémoire émulée (comportement exécuté par l'émulateur)
  hidden?: boolean
}

export interface AnimTask {
  id: number
  dead: boolean
  update: (t: AnimTask, vm: MoveAnimVm) => void
  data: number[]
  ramId?: number
  age?: number
  free?: boolean // créée par le code du jeu (CreateTask) : waitforvisualfinish ne l'attend pas
}

export type SpriteBehavior = (s: AnimSprite, args: number[], vm: MoveAnimVm) => void
export type TaskBehavior = (t: AnimTask, args: number[], vm: MoveAnimVm) => void
export interface BehaviorTable {
  sprites: Record<string, SpriteBehavior>
  tasks: Record<string, TaskBehavior>
}

// Lecture d'une animation d'images (changements d'image avec durées).
export class AnimPlayer {
  idx = 0
  tick = 0
  ended = false
  private seq: AnimFrame[] = []
  loopLeft = 0
  constructor(private all: AnimFrame[][]) {
    this.start(0)
  }
  start(n: number): void {
    this.seq = this.all[n] ?? []
    this.idx = 0
    this.tick = 0
    this.ended = this.seq.length === 0
    this.loopLeft = 0
    this.settle()
  }
  get frame(): { img: number; h: boolean; v: boolean } {
    const f = this.seq[this.idx]
    return f && 'img' in f ? f : { img: 0, h: false, v: false }
  }
  // Passe les commandes de boucle/saut pour tomber sur une image.
  private settle(): void {
    for (let guard = 0; guard < 16; guard++) {
      const f = this.seq[this.idx]
      if (!f) {
        this.ended = true
        return
      }
      if ('img' in f) return
      if ('jump' in f) {
        this.idx = f.jump
      } else {
        this.idx++
      }
    }
  }
  step(): void {
    if (this.ended) return
    const f = this.seq[this.idx]
    if (!f || !('img' in f)) return
    this.tick++
    if (this.tick >= Math.max(1, f.dur)) {
      this.tick = 0
      this.idx++
      this.settle()
    }
  }
}

// Lecture d'une animation d'agrandissement / rotation (échelle en 8.8, angle en tours).
export class AffinePlayer {
  sx = 1
  sy = 1
  angle = 0
  ended = true
  started = false // une animation d'agrandissement a-t-elle été lancée ?
  private seq: AffineFrame[] = []
  private idx = 0
  private left = 0
  constructor(private all: AffineFrame[][]) {}
  start(n: number): void {
    this.started = true
    this.seq = this.all[n] ?? []
    this.idx = 0
    this.left = 0
    this.ended = this.seq.length === 0
    this.sx = 1
    this.sy = 1
    this.angle = 0
    this.advance()
  }
  private advance(): void {
    for (let guard = 0; guard < 32; guard++) {
      const f = this.seq[this.idx]
      if (!f || 'end' in f) {
        this.ended = true
        return
      }
      if ('jump' in f) {
        this.idx = f.jump
        continue
      }
      if ('loop' in f) {
        this.idx++
        continue
      }
      if (f.dur === 0) {
        this.sx = f.x / 256
        this.sy = f.y / 256
        this.angle = f.rot / 256
        this.idx++
        continue
      }
      this.left = f.dur
      return
    }
    this.ended = true
  }
  step(): void {
    if (this.ended) return
    const f = this.seq[this.idx]
    if (!f || !('dur' in f)) return
    this.sx += f.x / 256
    this.sy += f.y / 256
    this.angle += f.rot / 256
    this.left--
    if (this.left <= 0) {
      this.idx++
      this.advance()
    }
  }
}

interface Frame {
  cmds: AnimCmd[]
  pc: number
}

const s16 = (v: number): number => (v & 0x8000 ? v - 0x10000 : v)

const STUCK_FRAMES = 50
// commandes exécutées par le vrai code : monbg/clearmonbg (0a, 0b, 22, 23), fonds (14-18, 25), priorités (28-2a), invisible/visible (2b, 2c)
const REAL_OPS = new Set([0x0a, 0x0b, 0x14, 0x15, 0x16, 0x17, 0x18, 0x22, 0x23, 0x25, 0x28, 0x29, 0x2a, 0x2b, 0x2c])
const STILL_FRAMES = 90
const TAIL_FRAMES = 60
const WAIT_FRAMES = 120

export class MoveAnimVm {
  sprites: AnimSprite[] = []
  tasks: AnimTask[] = []
  args: number[] = new Array(8).fill(0)
  mons: [Point, Point] = [{ x: 0, y: 0 }, { x: 0, y: 0 }] // décalage des monstres (secousses, glissades)
  done = false
  frame = 0
  stuckCut = 0
  tailCut = 0
  waitCut = 0
  private waitAge = 0
  private tailAge = 0
  private lastSig = ''
  private cmdWait = false // une commande du jeu attend (fondu du fond...)
  private lastChange = 0
  maxTaskAge = 0
  maxSpriteAge = 0
  capped = 0 // effets coupés par les garde-fous (diagnostic)
  private stack: Frame[]
  private delay = 0
  private waiting = false
  private nextId = 1
  private sounds: PendingSe[] = []
  private soundWait = false

  constructor(
    private data: MoveAnimData,
    moveId: number,
    readonly ctx: AnimContext,
    private table: BehaviorTable,
    readonly engine: AnimEngine | null = null
  ) {
    engine?.begin(this)
    const key = data.moves[moveId]
    this.stack = [{ cmds: (key && data.scripts[key]) || [], pc: 0 }]
  }

  allocId(): number {
    return this.nextId++
  }

  get active(): number {
    let n = this.sprites.length
    for (const t of this.tasks) if (!t.free) n++
    return n
  }

  // Un pas = une image du jeu (1/60 s).
  step(): void {
    if (this.done) return
    this.frame++
    if (this.engine?.failed) {
      this.finish()
      return
    }
    this.runScript()
    this.stepSounds()
    for (const t of this.tasks) if (!t.dead) (t.ramId !== undefined ? this.engine?.stepTask(t) : t.update(t, this))
    for (const s of this.sprites) {
      if (s.dead) continue
      s.anim.step()
      s.affine.step()
      if (s.ram !== undefined) this.engine?.stepSprite(s)
      else s.update?.(s, this)
    }
    this.engine?.tick()
    // garde-fou : un effet qui dure trop (ex. attend un fondu de palette non reproduit) est coupé
    for (const t of this.tasks) {
      t.age = (t.age ?? 0) + 1
      this.maxTaskAge = Math.max(this.maxTaskAge, t.age)
      if (t.age > 240 && !t.dead) { t.dead = true; this.capped++ }
    }
    for (const s of this.sprites) {
      s.age = (s.age ?? 0) + 1
      this.maxSpriteAge = Math.max(this.maxSpriteAge, s.age)
      // sprite qui clignote sur place sans jamais bouger ni disparaitre (fin attendue qui ne vient pas)
      const pos = `${s.x},${s.y},${s.x2},${s.y2},${s.affine.angle},${s.affine.sx},${s.affine.sy}`
      if (pos !== s.posSig) {
        s.posSig = pos
        s.posAge = 0
      } else if (++s.posAge! > STILL_FRAMES && !s.dead) {
        s.dead = true
        this.stuckCut++
      }
      if (s.age > 420 && !s.dead) { s.dead = true; this.capped++ }
    }
    // effets figés : plus rien ne bouge ni ne change d'image depuis 1 s (hors pause voulue du script) -> on coupe
    const sig = this.signature()
    if (sig !== this.lastSig || this.delay > 0 || this.cmdWait) {
      this.lastSig = sig
      this.lastChange = this.frame
    } else if (this.frame - this.lastChange > STUCK_FRAMES) {
      for (const t of this.tasks) t.dead = true
      for (const s of this.sprites) s.dead = true
      this.stuckCut++
    }
    // le script attend la fin des effets depuis trop longtemps (fin qui ne vient jamais)
    if (this.waiting && this.active > 0) {
      if (++this.waitAge > WAIT_FRAMES) {
        for (const t of this.tasks) t.dead = true
        for (const s of this.sprites) s.dead = true
        this.waitCut++
        this.waitAge = 0
      }
    } else this.waitAge = 0
    // le script est fini mais des sprites tournent encore : on leur laisse un court délai
    if (this.stack.length === 0 && this.active > 0) {
      if (++this.tailAge > TAIL_FRAMES) {
        for (const t of this.tasks) t.dead = true
        for (const s of this.sprites) s.dead = true
        this.tailCut++
      }
    }
    if (this.frame > 1200) {
      this.stack = []
      this.sounds = []
    }
    this.sprites = this.sprites.filter((s) => !s.dead)
    this.tasks = this.tasks.filter((t) => !t.dead)
    if (this.stack.length === 0 && this.active === 0 && this.sounds.length === 0) this.finish()
  }

  // Pan du script (-64 = côté attaquant, 63 = côté cible) -> pan stéréo de la scène (joueur à gauche), comme BattleAnimAdjustPanning.
  private pan(raw: number): number {
    // animation de statut : le jeu force le son du côté du monstre touché (statusAnimActive)
    if (this.ctx.statusAnim) return this.ctx.attacker === 1 ? 63 / 64 : -1
    const p = Math.max(-64, Math.min(63, (raw << 24) >> 24)) / 64
    return this.ctx.attacker === 1 ? -p : p
  }

  private stepSounds(): void {
    for (const p of this.sounds) {
      if (--p.wait > 0) continue
      this.ctx.sound?.(p.se, p.pan)
      p.left--
      p.wait = p.every
    }
    this.sounds = this.sounds.filter((p) => p.left > 0)
  }

  // Commandes de son du script (numéros et pans lus dans la ROM).
  private soundCmd(c: AnimCmd): void {
    const b = c as number[]
    const se = (b[1] ?? 0) | ((b[2] ?? 0) << 8)
    switch (b[0]) {
      case 0x09: // playse : sans pan
        this.ctx.sound?.(se, 0)
        break
      case 0x19: // playsewithpan
      case 0x1b: // panse : glisse d'un pan à l'autre (on garde le départ)
      case 0x26:
      case 0x27:
        this.ctx.sound?.(se, this.pan(b[3] ?? 0))
        break
      case 0x1c: // loopsewithpan : n fois, toutes les w images
        this.sounds.push({ wait: 1, se, pan: this.pan(b[3] ?? 0), every: Math.max(1, b[4] ?? 1), left: Math.max(1, b[5] ?? 1) })
        break
      case 0x1d: // waitplaysewithpan : après w images
        this.sounds.push({ wait: Math.max(1, b[4] ?? 1), se, pan: this.pan(b[3] ?? 0), every: 1, left: 1 })
        break
      case 0x2f: // stopsound
        this.sounds = []
        this.ctx.stopSound?.()
        break
    }
  }

  private signature(): string {
    let k = `${this.mons[0].x},${this.mons[0].y},${this.mons[1].x},${this.mons[1].y}|${this.sprites.length}|${this.tasks.length}|${this.stack.length}`
    for (const s of this.sprites) {
      const f = s.anim.frame
      k += `;${s.x},${s.y},${s.x2},${s.y2},${f.img},${f.h ? 1 : 0}${f.v ? 1 : 0},${s.affine.angle},${s.affine.sx},${s.affine.sy},${s.hidden ? 1 : 0}`
    }
    return k
  }

  private finish(): void {
    this.done = true
    this.mons = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
  }

  private runScript(): void {
    if (this.delay > 0) {
      this.delay--
      if (this.delay > 0) return
    }
    if (this.waiting) {
      if (this.active > 0) return
      this.waiting = false
    }
    if (this.soundWait) {
      if (this.sounds.length > 0) return
      this.soundWait = false
    }
    for (let guard = 0; guard < 400 && this.stack.length > 0; guard++) {
      const top = this.stack[this.stack.length - 1]
      const c = top.cmds[top.pc++]
      if (!c) {
        this.stack.pop()
        continue
      }
      const op = c[0] as number
      switch (op) {
        case 0x02:
          this.createSprite(c)
          break
        case 0x03:
        case 0x1f:
          this.createTask(c)
          break
        case 0x04:
          if ((c[1] as number) > 0) {
            this.delay = c[1] as number
            return
          }
          break
        case 0x05:
          if (this.active > 0) {
            this.waiting = true
            return
          }
          break
        case 0x08:
          this.stack = []
          return
        case 0x0e:
          this.stack.push({ cmds: this.data.scripts[c[1] as string] ?? [], pc: 0 })
          break
        case 0x0f:
          this.stack.pop()
          break
        case 0x10:
          this.args[c[1] as number] = (c[2] as number) | ((c[3] as number) << 8)
          this.engine?.setArg(c[1] as number, this.args[c[1] as number]) // les tâches déjà lancées le lisent aussi
          break
        case 0x11:
          this.stack.push({ cmds: this.data.scripts[c[1] as string] ?? [], pc: 0 })
          break
        case 0x13:
          this.stack[this.stack.length - 1] = { cmds: this.data.scripts[c[1] as string] ?? [], pc: 0 }
          break
        case 0x21:
          if (s16(this.args[c[1] as number] ?? 0) === s16(c[2] as number)) {
            this.stack[this.stack.length - 1] = { cmds: this.data.scripts[c[3] as string] ?? [], pc: 0 }
          }
          break
        case 0x09:
        case 0x19:
        case 0x1b:
        case 0x1c:
        case 0x1d:
        case 0x26:
        case 0x27:
        case 0x2f:
          this.soundCmd(c)
          break
        case 0x20: // waitsound : attend les sons en attente
          if (this.sounds.length > 0) {
            this.soundWait = true
            return
          }
          break
        case 0x0c: // setalpha : mélange BLDCNT (2e cible : tout) + BLDALPHA (eva, evb)
          this.engine?.setGpuReg(0x50, 0x3f40)
          this.engine?.setGpuReg(0x52, ((c[1] as number) & 255) | (((c[2] as number) & 255) << 8))
          break
        case 0x0d: // blendoff
          this.engine?.setGpuReg(0x50, 0)
          this.engine?.setGpuReg(0x52, 0)
          break
        case 0x1e: // setbldcnt
          this.engine?.setGpuReg(0x50, ((c[1] as number) & 255) | (((c[2] as number) & 255) << 8))
          break
        default:
          // monbg, fadetobg, invisible... : la vraie commande du jeu, exécutée dans l'émulateur
          if (this.engine && REAL_OPS.has(op)) {
            this.cmdWait = !runCmd(this.engine, c as number[])
            if (this.cmdWait) {
              top.pc--
              return
            }
          }
          break
      }
    }
  }

  private createSprite(c: AnimCmd): void {
    const tpl = this.data.templates[c[1] as string]
    const args = (c.slice(3) as number[]).map(s16)
    const beh = tpl && !this.engine ? this.table.sprites[tpl.cb] : undefined
    if (!tpl || (!beh && !this.engine)) return // comportement pas encore réécrit : le sprite est ignoré
    // createsprite pose le sprite sur la cible ; les comportements corrigent ensuite sa position
    const at = this.ctx.center(this.ctx.target)
    const s: AnimSprite = {
      id: this.nextId++,
      tpl,
      x: at.x,
      y: at.y,
      x2: 0,
      y2: 0,
      priority: c[2] as number,
      data: new Array(8).fill(0),
      dead: false,
      anim: new AnimPlayer(tpl.anims),
      affine: new AffinePlayer(tpl.affine),
      update: null
    }
    if (beh) beh(s, args, this)
    else if (!this.engine?.createSprite(s, parseInt(tpl.cbAddr, 16), args)) return
    this.sprites.push(s)
  }

  private createTask(c: AnimCmd): void {
    const beh = this.engine ? undefined : this.table.tasks[c[1] as string]
    const addr = this.data.taskAddrs[c[1] as string]
    if (!beh && !(this.engine && addr)) return
    const t: AnimTask = { id: this.nextId++, dead: false, update: () => undefined, data: new Array(8).fill(0) }
    const args = (c.slice(3) as number[]).map(s16)
    if (beh) beh(t, args, this)
    else if (!this.engine?.createTask(t, parseInt(addr, 16), args)) return
    this.tasks.push(t)
  }

  // Les animations de ce script sont-elles toutes réécrites ? (sinon on garde l'effet simple)
  static supports(data: MoveAnimData, moveId: number, table: BehaviorTable): boolean {
    const start = data.moves[moveId]
    if (!start) return false
    const seen = new Set<string>()
    const stack = [start]
    let any = false
    while (stack.length > 0) {
      const k = stack.pop() as string
      if (seen.has(k)) continue
      seen.add(k)
      for (const c of data.scripts[k] ?? []) {
        const op = c[0] as number
        if (op === 0x02) {
          any = true
          const t = data.templates[c[1] as string]
          if (!t || !table.sprites[t.cb]) return false
        } else if (op === 0x03 || op === 0x1f) {
          any = true
          if (!table.tasks[c[1] as string]) return false
        } else if (op === 0x0e || op === 0x13 || op === 0x11) stack.push(c[1] as string)
        else if (op === 0x21) stack.push(c[3] as string)
        if (op === 0x11) stack.push(c[2] as string)
      }
    }
    return any
  }
}

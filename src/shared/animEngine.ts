import { STATS_ANIM } from './battleAnims'
import { canonFp, EM_ALLOC, EM_IS_CONTEST } from './animAliases'
import { Cpu, EWRAM, IWRAM, Memory } from './thumb'
import type { MoveAnimData, SpriteTemplate } from './moveAnimTypes'
import { readTemplateRom } from './templateRead'
import { findCmdGlobals, HLE_MONS, loadMons, PRE, startPalFade, stepPalFade, type HwFade, type MonPic, type PalFade } from './animMons'
import { AffinePlayer, AnimPlayer } from './moveAnimVm'
import type { AnimSprite, AnimTask, MoveAnimVm } from './moveAnimVm'

// Fait tourner le VRAI code des comportements d'animation (lu dans la ROM) dans l'émulateur Thumb.
// Les structures du jeu (sprites, tâches, arguments d'animation) vivent dans la mémoire émulée ;
// les fonctions du moteur qui touchent au reste du jeu sont remplacées par du JavaScript (HLE),
// reconnues par leur EMPREINTE donc valables aussi sur une autre ROM.

const SPR = 68 // taille d'un sprite du jeu
const TASK = 40 // taille d'une tâche
const NUM_SPR = 64
const NUM_TASK = 16
const WORK = 0x20000 // RAM libre pour les structures qui ne sont pas reliées à une adresse du jeu
const HEAP = EWRAM + 0x30000 // blocs réservés par Alloc / AllocZeroed
const HEAP_END = EWRAM + 0x3e000

interface Globals {
  args: number
  attacker: number
  target: number
  spriteIds: number
  sprites: number
  tasks: number
  fade: number // gPaletteFade
  spritesData: number // gBattleSpritesDataPtr (0 : inconnu)
  bg: BgGlobals | null // fonds du combat (BG) ; null : pas trouvés dans la ROM
  cmds: number[] // fonctions des commandes de script (vide : inconnues)
  scriptPtr: number // sBattleAnimScriptPtr
  unfaded: number // gPlttBufferUnfaded
  faded: number // gPlttBufferFaded
  monGfx: number // gMonSpritesGfxPtr : images des monstres décompressées (lues par monbg)
  monBgTasks: number // numéros des 2 tâches de fond d'un monstre (255 = aucune)
  loadMoveBg: number
  loadDefaultBg: number
}

interface BgGlobals {
  init: number
  templates: number
  setTilemap: number
  tilesPtr: number
  mapPtr: number
  scroll: number
  showBg: number
  setBgAttr: number
}

const s16 = (v: number): number => (v << 16) >> 16

// Adresses mémoire (RAM) lues par les instructions « ldr =adresse » d'une fonction, dans l'ordre d'apparition.
function literals(rom: Uint8Array, addr: number): number[] {
  const out: number[] = []
  let o = addr & 0x1ffffff & ~1
  for (let n = 0; n < 90; n++, o += 2) {
    const h = rom[o] | (rom[o + 1] << 8)
    if ((h & 0xf800) === 0x4800) {
      const a = ((o + 4) & ~3) + (h & 255) * 4
      const v = (rom[a] | (rom[a + 1] << 8) | (rom[a + 2] << 16) | (rom[a + 3] << 24)) >>> 0
      const top = v >>> 24
      if ((top === 2 || top === 3) && !out.includes(v)) out.push(v)
    }
  }
  return out
}

export class AnimEngine {
  mem: Memory
  cpu: Cpu
  g: Globals
  vm: MoveAnimVm | null = null
  unknown = new Set<string>() // fonctions du jeu appelées mais pas reconnues (diagnostic)
  failed: string | null = null
  private fps = new Map<number, string>()
  private hooks = new Map<number, ((cpu: Cpu, addr: number) => void) | null>()
  private spriteAt = new Map<number, AnimSprite>()
  private taskAt = new Map<number, AnimTask>()
  private tpls = new Map<number, SpriteTemplate | null>()
  private fadeFrames = 0
  cryBusy = 0 // images restantes du cri en cours (les tâches du jeu attendent sa fin)
  private work = EWRAM + 0x3f000
  gpuBuf = 0 // tampon des registres vidéo du jeu (1er littéral de SetGpuReg)
  palFaded = 0 // gPlttBufferFaded : palettes affichées (dernier littéral de LoadPalette)
  scanline = 0 // gScanlineEffect (1er littéral de ScanlineEffect_SetParams) : effet ligne par ligne
  lineBufs = 0 // gScanlineEffectRegBuffers : 2 tableaux d'une valeur par ligne
  private heap = HEAP // prochaine adresse libre pour Alloc/AllocZeroed
  mons: (MonPic | null)[] = [null, null] // image 4 bits + palette de chaque monstre (fournies par l'affichage)
  animBg = false // fond d'attaque (fadetobg) chargé dans le fond 3
  palFade: PalFade | null = null // fondu de palette en cours (BeginNormalPaletteFade)
  hwFade: HwFade | null = null // fondu matériel en cours (assombrit le fond 3)
  oamMatrices = 0 // gOamMatrices (2e littéral de SetSpriteRotScale)
  scriptBuf = 0 // copie d'une commande de script, lue par la vraie fonction du jeu

  // Alloc / AllocZeroed du jeu : simple pile dans une zone libre de la RAM émulée (remise à zéro à chaque animation).
  alloc(size: number): number {
    const at = this.heap
    const n = (size + 3) & ~3
    if (at + n > HEAP_END) return 0
    for (let i = 0; i < n; i += 4) this.mem.w32(at + i, 0)
    this.heap += n
    return at
  }

  static create(rom: Uint8Array, data: MoveAnimData): AnimEngine | null {
    const anchorTask = data.taskAddrs['790d4f5e']
    if (!anchorTask) return null
    // Variables du moteur : gBattleAnimArgs, gBattleAnimAttacker (+0x18), gBattleAnimTarget (+0x19), gBattlerSpriteIds, gSprites.
    // Rouge Feu : le comportement d'empreinte 7311e035 ; sinon (Émeraude) n'importe quel comportement qui les lit dans cet ordre.
    let a: number[] = []
    const known = Object.values(data.templates).find((t) => t.cb === '7311e035')
    if (known) a = literals(rom, parseInt(known.cbAddr, 16) | 1)
    else {
      for (const tpl of Object.values(data.templates)) {
        const l = literals(rom, parseInt(tpl.cbAddr, 16) | 1)
        if (l.length >= 5 && l[1] === l[0] + 0x18 && l[2] === l[0] + 0x19) {
          a = l
          break
        }
      }
    }
    const t = literals(rom, parseInt(anchorTask, 16) | 1)
    if (a.length < 5 || t.length < 1) return null
    // gSprites (64 sprites de 68 octets) est toujours placé avant gBattlerSpriteIds (4 octets) en RAM, quel que soit l'ordre de lecture
    if (a[3] < a[4]) [a[3], a[4]] = [a[4], a[3]]
    const fadeAnchor = data.taskAddrs['fb89c0ff']
    const f = fadeAnchor ? literals(rom, parseInt(fadeAnchor, 16) | 1) : []
    // gBattleSpritesDataPtr : 1re adresse RAM lue par la tâche de l'animation « changement de stats »
    let spritesData = 0
    const statsCmd = data.scripts[data.moves[STATS_ANIM] ?? '']?.find((c) => c[0] === 0x03)
    const statsTask = statsCmd ? data.taskAddrs[String(statsCmd[1])] : undefined
    if (statsTask) spritesData = literals(rom, parseInt(statsTask, 16) | 1)[0] ?? 0
    const b = data.bg
    const n = (v: string): number => parseInt(v, 16)
    const bg = b ? { init: n(b.init), templates: n(b.templates), setTilemap: n(b.setTilemap), tilesPtr: n(b.tilesPtr), mapPtr: n(b.mapPtr), scroll: n(b.scroll), showBg: n(b.showBg), setBgAttr: n(b.setBgAttr) } : null
    const g: Globals = { args: a[0], attacker: a[1], target: a[2], spriteIds: a[3], sprites: a[4], tasks: t[0], fade: 0, spritesData, bg, ...findCmdGlobals(rom, data) }
    void f
    const e = new AnimEngine(rom, g)
    e.palFaded = g.faded
    return e
  }

  constructor(
    readonly rom: Uint8Array,
    g: Globals
  ) {
    this.g = g
    this.mem = new Memory(rom)
    this.cpu = new Cpu(this.mem)
    this.cpu.hook = (addr) => this.onCall(addr)
  }

  // Remet toute la mémoire à zéro avant une nouvelle animation.
  begin(vm: MoveAnimVm): void {
    this.vm = vm
    this.mem.clear()
    this.spriteAt.clear()
    this.taskAt.clear()
    this.fadeFrames = 0
    this.cryBusy = 0
    this.heap = HEAP
    this.failed = null
    this.animBg = false
    this.hwFade = null
    this.palFade = null
    const m = this.mem
    m.w8(this.g.attacker, vm.ctx.attacker)
    m.w8(this.g.target, vm.ctx.target)
    // gBattleSpritesDataPtr->animationData->animArg (lu par les animations générales, ex. changement de stats)
    if (vm.ctx.animArg !== undefined && this.g.spritesData) {
      const sd = EWRAM + 0x3e000
      const anim = sd + 0x40
      m.w32(this.g.spritesData, sd)
      m.w32(sd + 8, anim)
      m.w16(anim, vm.ctx.animArg)
    }
    // gAnimBattlerSpecies (u16 x4) suit gBattleAnimAttacker/Target (vu dans SoundTask_PlayDoubleCry, ROM FR) : non nul pour que les cris partent
    for (let i = 0; i < 4; i++) m.w16(((this.g.target + 2) & ~1) + i * 2, 1)
    // sprites des deux monstres : indices 0 (joueur) et 1 (adversaire)
    m.w8(this.g.spriteIds + 0, 0)
    m.w8(this.g.spriteIds + 1, 1)
    for (const side of [0, 1] as const) {
      const base = this.g.sprites + side * SPR
      const c = vm.ctx.center(side)
      m.w16(base + 32, c.x)
      m.w16(base + 34, c.y)
      m.w8(base + 62, 0x01) // « utilisé » : le moteur du jeu ne doit pas réutiliser ce sprite
      m.w8(base + 3, side << 1) // matrice de rotation n° side
      m.w8(base + 5, side << 4) // palette n° side (comme les monstres du jeu : palette = numéro du combattant)
    }
    this.initBg()
    loadMons(this)
  }

  // Fonds du combat préparés comme le jeu : gabarits des 4 fonds, puis tampons des animations (fonds 1 et 2).
  private initBg(): void {
    const b = this.g.bg
    if (!b) return
    this.run(b.init, [0, b.templates, 4])
    const tiles = this.alloc(0x2000)
    const map = this.alloc(0x1000)
    this.mem.w32(b.tilesPtr, tiles)
    this.mem.w32(b.mapPtr, map)
    this.run(b.setTilemap, [1, map])
    this.run(b.setTilemap, [2, map])
    // fin de l'intro du combat : les fonds 1 et 2 prennent leurs tuiles au bloc 0 (les animations les placent à la tuile 0x200)
    this.run(b.setBgAttr, [1, 1, 0])
    this.run(b.setBgAttr, [2, 1, 0])
    for (let i = 0; i < 4; i++) this.run(b.showBg, [i])
  }

  // SetGpuReg du jeu : tampon des registres (lu par GetGpuReg) + registre réel (lu par l'affichage).
  setGpuReg(reg: number, v: number): void {
    if (this.gpuBuf) this.mem.w16(this.gpuBuf + reg, v)
    this.mem.w16(0x04000000 + reg, v)
  }
  gpuReg(reg: number): number {
    return this.mem.r16(0x04000000 + reg)
  }

  setArg(i: number, v: number): void {
    this.mem.w16(this.g.args + (i & 7) * 2, v)
  }

  private args(a: number[]): void {
    for (let i = 0; i < 8; i++) this.mem.w16(this.g.args + i * 2, a[i] ?? 0)
  }

  run(addr: number, params: number[]): number {
    try {
      return this.cpu.call(addr | 1, params)
    } catch (e) {
      this.failed = (e as Error).message + " @" + this.cpu.r[15].toString(16) + " dans " + addr.toString(16)
      return 0
    }
  }

  // Premier emplacement de sprite libre (jamais pris, détruit par le jeu ou coupé par le garde-fou) : les emplacements
  // sont réutilisés, comme dans le jeu ; sinon les longues animations (Émeraude surtout) manquaient de place.
  private freeSprite(): number {
    for (let i = 2; i < NUM_SPR; i++) {
      const base = this.g.sprites + i * SPR
      if (!(this.mem.r8(base + 62) & 1) || this.spriteAt.get(base)?.dead) return i
    }
    return -1
  }

  private freeTask(): number {
    for (let i = 0; i < NUM_TASK; i++) {
      if (!this.mem.r8(this.g.tasks + i * TASK + 4) || this.taskAt.get(i)?.dead) return i
    }
    return -1
  }

  // --- sprites ---
  createSprite(s: AnimSprite, cb: number, args: number[]): boolean {
    const idx = this.freeSprite()
    if (idx < 0) return false
    const base = this.g.sprites + idx * SPR
    for (let i = 0; i < SPR; i += 4) this.mem.w32(base + i, 0)
    this.mem.w32(base + 28, cb | 1)
    this.mem.w16(base + 32, s.x)
    this.mem.w16(base + 34, s.y)
    this.mem.w8(base + 62, 1)
    s.ram = base
    this.spriteAt.set(base, s)
    this.args(args)
    this.syncIn(s)
    this.callSprite(s)
    return true
  }

  private syncIn(s: AnimSprite): void {
    const base = s.ram as number
    const flags = this.mem.r8(base + 63)
    const next = (s.anim.ended ? 0x10 : 0) | (s.affine.started && s.affine.ended ? 0x20 : 0)
    this.mem.w8(base + 63, (flags & ~0x30) | next)
  }

  private callSprite(s: AnimSprite): void {
    const base = s.ram as number
    const cb = this.mem.r32(base + 28)
    if (cb) this.run(cb, [base])
    // animation d'images demandée par StartSpriteAnim (drapeau « début »)
    const flags = this.mem.r8(base + 63)
    if (flags & 0x04) {
      s.anim.start(this.mem.r8(base + 42))
      this.mem.w8(base + 63, flags & ~0x04)
    }
    s.x = s16(this.mem.r16(base + 32))
    s.y = s16(this.mem.r16(base + 34))
    s.x2 = s16(this.mem.r16(base + 36))
    s.y2 = s16(this.mem.r16(base + 38))
    s.hidden = (this.mem.r8(base + 62) & 0x04) !== 0
    if (!(this.mem.r8(base + 62) & 0x01)) s.dead = true
  }

  stepSprite(s: AnimSprite): void {
    if (s.ram === undefined) return
    this.syncIn(s)
    this.callSprite(s)
  }

  // CreateSprite() du jeu : le code de la ROM crée lui-même des sprites enfants (étincelles, éclairs...)
  spawn(tpl: number, x: number, y: number, sub: number): number {
    const vm = this.vm
    const idx = vm ? this.freeSprite() : -1
    if (!vm || idx < 0) return 64
    let t = this.tpls.get(tpl)
    if (t === undefined) {
      t = readTemplateRom(this.rom, tpl & 0x1ffffff)
      this.tpls.set(tpl, t)
    }
    if (!t) return 64
    const base = this.g.sprites + idx * SPR
    for (let i = 0; i < SPR; i += 4) this.mem.w32(base + i, 0)
    this.mem.w32(base + 24, tpl)
    this.mem.w32(base + 28, this.mem.r32(tpl + 20))
    this.mem.w16(base + 32, x)
    this.mem.w16(base + 34, y)
    this.mem.w8(base + 62, 1)
    const s: AnimSprite = {
      id: vm.allocId(),
      tpl: t,
      x,
      y,
      x2: 0,
      y2: 0,
      priority: sub,
      data: new Array(8).fill(0),
      dead: false,
      anim: new AnimPlayer(t.anims),
      affine: new AffinePlayer(t.affine),
      update: null,
      ram: base
    }
    this.spriteAt.set(base, s)
    vm.sprites.push(s)
    return idx
  }

  // --- tâches ---
  // CreateTask() du jeu : une tâche en crée une autre (exécutée à partir de l'image suivante, comme le jeu)
  spawnTask(fn: number, prio: number): number {
    const vm = this.vm
    const id = vm ? this.freeTask() : -1
    if (!vm || id < 0) return 0
    const base = this.g.tasks + id * TASK
    for (let i = 0; i < TASK; i += 4) this.mem.w32(base + i, 0)
    this.mem.w32(base + 0, fn | 1)
    this.mem.w8(base + 4, 1)
    this.mem.w8(base + 7, prio)
    const t: AnimTask = { id: vm.allocId(), dead: false, update: () => undefined, data: new Array(8).fill(0), ramId: id, free: true }
    this.taskAt.set(id, t)
    vm.tasks.push(t)
    return id
  }

  createTask(t: AnimTask, fn: number, args: number[]): boolean {
    const id = this.freeTask()
    if (id < 0) return false
    const base = this.g.tasks + id * TASK
    for (let i = 0; i < TASK; i += 4) this.mem.w32(base + i, 0)
    this.mem.w32(base + 0, fn | 1)
    this.mem.w8(base + 4, 1)
    t.ramId = id
    this.taskAt.set(id, t)
    this.args(args)
    this.callTask(t)
    return true
  }

  private callTask(t: AnimTask): void {
    const id = t.ramId as number
    const base = this.g.tasks + id * TASK
    const fn = this.mem.r32(base)
    if (fn && this.mem.r8(base + 4)) this.run(fn, [id])
    if (!this.mem.r8(base + 4)) t.dead = true
  }

  stepTask(t: AnimTask): void {
    if (t.ramId === undefined) return
    this.callTask(t)
  }

  // Appelé une fois par image : fondu de palette, décalage des monstres.
  tick(): void {
    if (this.cryBusy > 0) this.cryBusy--
    if (this.hwFade) this.hwFade.frame++
    stepPalFade(this)
    if (this.fadeFrames > 0) {
      this.fadeFrames--
      if (this.fadeFrames === 0 && this.g.fade) this.mem.w8(this.g.fade + 7, this.mem.r8(this.g.fade + 7) & ~0x80)
    }
    const vm = this.vm
    if (!vm) return
    for (const side of [0, 1] as const) {
      const base = this.g.sprites + side * SPR
      const c = vm.ctx.center(side)
      const clamp = (v: number): number => Math.max(-80, Math.min(80, v))
      // le jeu déplace le monstre par x2/y2 ou en changeant sa position : on garde la somme des deux
      vm.mons[side] = {
        x: clamp(s16(this.mem.r16(base + 36)) + s16(this.mem.r16(base + 32)) - c.x),
        y: clamp(s16(this.mem.r16(base + 38)) + s16(this.mem.r16(base + 34)) - c.y)
      }
    }
  }

  // --- fonctions du moteur remplacées par du JavaScript ---
  private resolve(addr: number): ((cpu: Cpu, addr: number) => void) | null {
    if (this.hooks.has(addr)) return this.hooks.get(addr) ?? null
    const fp = canonFp(this.rom, addr | 1)
    const h = HLE[fp]
    // gPlttBufferFaded : 2e adresse RAM de LoadPalette (non estompé, estompé), 3e de LoadCompressedPalette (tampon, non estompé, estompé)
    if (fp === LOAD_PALETTE || fp === LOAD_COMPRESSED_PALETTE) this.palFaded ||= literals(this.rom, addr | 1)[fp === LOAD_PALETTE ? 1 : 2] ?? 0
    // ScanlineEffect_SetParams : le vrai code s'exécute ; on note où lire la cible et les valeurs par ligne
    if (fp === SCANLINE_SET_PARAMS && !this.scanline) {
      const l = literals(this.rom, addr | 1)
      this.scanline = l[0] ?? 0
      this.lineBufs = (l[1] ?? 0) & ~3
    }
    const fn = h ? (cpu: Cpu, a: number): void => h(this, cpu, a) : null
    if (!fn) this.unknown.add(addr.toString(16) + ":" + fp)
    this.hooks.set(addr, fn)
    return fn
  }

  private onCall(addr: number): boolean {
    let fp = this.fps.get(addr)
    if (fp === undefined) {
      fp = canonFp(this.rom, addr | 1)
      this.fps.set(addr, fp)
    }
    const pre = PRE[fp]
    if (pre) pre(this, this.cpu, addr)
    if (addr === this.g.loadMoveBg) this.animBg = true
    if (addr === this.g.loadDefaultBg) {
      this.animBg = false
      return true
    }
    const fn = this.resolve(addr)
    if (!fn) return false
    fn(this.cpu, addr)
    return true
  }

  coord(battler: number, type: number): number {
    const c = this.vm?.ctx.center(battler === 1 ? 1 : 0) ?? { x: 0, y: 0 }
    return type === 0 || type === 2 ? c.x : c.y
  }

  spriteFor(base: number): AnimSprite | undefined {
    return this.spriteAt.get(base)
  }
  taskFor(id: number): AnimTask | undefined {
    return this.taskAt.get(id)
  }
  literal0(addr: number): number {
    return literals(this.rom, addr | 1)[0] ?? 0
  }
  // Son joué par le code du jeu : pan du jeu (-64 gauche .. 63 droite), déjà ajusté au côté de l'attaquant.
  sound(se: number, pan: number): void {
    this.vm?.ctx.sound?.(se & 0xffff, Math.max(-1, Math.min(1, ((pan << 24) >> 24) / 64)))
  }
  // Cri : le jeu donne l'espèce (inconnue ici) et le pan, qui dit de quel côté vient le cri.
  cry(pan: number, mode: number): void {
    const p = (pan << 24) >> 24
    const side: 0 | 1 = p < 0 ? 0 : p > 0 ? 1 : (this.vm?.ctx.attacker ?? 0)
    this.vm?.ctx.cry?.(side, mode & 255)
    this.cryBusy = 50
  }
  startFade(frames: number): void {
    this.fadeFrames = Math.max(1, frames)
    if (this.g.fade) this.mem.w8(this.g.fade + 7, this.mem.r8(this.g.fade + 7) | 0x80)
  }
}

export type Hle = (e: AnimEngine, cpu: Cpu, addr: number) => void

const LOAD_PALETTE = '68f7b371' // LoadPalette(src, décalage, taille)
const LOAD_COMPRESSED_PALETTE = 'a0d4afac'
const SCANLINE_SET_PARAMS = '2373951a' // ScanlineEffect_SetParams(cible DMA, contrôle, état)

// Empreinte -> remplacement. Les noms sont ceux du jeu d'origine ; les empreintes ont été relevées sur la ROM FR.
export const HLE: Record<string, Hle> = {
  // BeginNormalPaletteFade(palettes, délai, début, fin, couleur) : on attend la fin du fondu (drapeau « actif » de gPaletteFade)
  '6b2903c6': (e, cpu, addr) => {
    if (!e.g.fade) e.g.fade = e.literal0(addr)
    const delay = cpu.r[1] << 24 >> 24
    e.startFade(startPalFade(e, cpu.r[0], delay, cpu.r[2] & 255, cpu.r[3] & 255, e.mem.r16(cpu.r[13])))
    cpu.r[0] = 1
  },
  // GetAnimBattlerSpriteId(qui) : 0 = attaquant, 1 = cible (les partenaires n'existent pas en combat simple)
  "3732441f": (e, cpu) => {
    const w = cpu.r[0] & 255
    cpu.r[0] = w === 0 ? e.vm?.ctx.attacker ?? 0xff : w === 1 ? e.vm?.ctx.target ?? 0xff : 0xff
  },
  // CreateSprite(modèle, x, y, priorité) -> numéro du sprite
  "2a0e1fa8": (e, cpu) => void (cpu.r[0] = e.spawn(cpu.r[0], (cpu.r[1] << 16) >> 16, (cpu.r[2] << 16) >> 16, cpu.r[3] & 255)),
  // GetBattlerSpriteCoord(battler, type)
  '56170e0c': (e, cpu) => void (cpu.r[0] = e.coord(cpu.r[0] & 255, cpu.r[1] & 255) & 255),
  // GetBattlerSpriteCoord2(battler, type)
  '85fa6b99': (e, cpu) => void (cpu.r[0] = e.coord(cpu.r[0] & 255, cpu.r[1] & 255) & 255),
  // IsBattlerSpritePlayerSide / « le monstre est-il à l'adversaire ? »
  fb1dfd39: (_e, cpu) => void (cpu.r[0] = (cpu.r[0] & 255) === 1 ? 1 : 0),
  // StartSpriteAffineAnim(sprite, n)
  '2372a97f': (e, cpu) => {
    const s = e.spriteFor(cpu.r[0])
    if (s) s.affine.start(cpu.r[1] & 255)
  },
  // Alloc(taille) / AllocZeroed(taille) / Free(ptr) : le tas du jeu n'existe pas en mémoire émulée
  d91ae66c: (e, cpu) => void (cpu.r[0] = e.alloc(cpu.r[0])),
  // Émeraude : Alloc / AllocZeroed / Free ont la même forme (Free reçoit une adresse de RAM, Alloc une taille)
  [EM_ALLOC]: (e, cpu) => {
    if (cpu.r[0] < 0x02000000) cpu.r[0] = e.alloc(cpu.r[0])
  },
  // IsContest() : faux (le combat est un vrai combat) ; le jeu le lit dans gMain.inBattle, absent de la mémoire émulée
  [EM_IS_CONTEST]: (_e, cpu) => void (cpu.r[0] = 0),
  e388b83e: (e, cpu) => void (cpu.r[0] = e.alloc(cpu.r[0])),
  '73f9ae24': () => undefined,
  // PlaySE(chanson)
  '5046c7cf': (e, cpu) => e.sound(cpu.r[0], 0),
  // PlaySE12WithPanning(chanson, pan)
  '3fc216be': (e, cpu) => e.sound(cpu.r[0], cpu.r[1]),
  // PlaySE1WithPanning / PlaySE2WithPanning(chanson, pan) : même code
  '7c1ed18a': (e, cpu) => e.sound(cpu.r[0], cpu.r[1]),
  // PlayCry3(espèce, pan, mode)
  '577ffb31': (e, cpu) => e.cry(cpu.r[1], cpu.r[2]),
  // Émeraude : même cri, la musique restant baissée (cris avec écho)
  '70b03cb5': (e, cpu) => e.cry(cpu.r[1], cpu.r[2]),
  // IsBattlerSpriteVisible(battler) : seuls les deux monstres du combat simple (0 et 1) existent
  a68864fc: (_e, cpu) => void (cpu.r[0] = (cpu.r[0] & 255) < 2 ? 1 : 0),
  // GetMonData(mon, champ) : l'équipe n'est pas en mémoire émulée ; l'espèce (11, 65) doit juste être non nulle pour que le cri parte
  '6a888606': (_e, cpu) => void (cpu.r[0] = cpu.r[1] === 11 || cpu.r[1] === 65 ? 1 : 0),
  // IsCryPlaying() : vrai tant que le cri dure
  '5268b432': (e, cpu) => void (cpu.r[0] = e.cryBusy > 0 ? 1 : 0),
  // BattleAnimAdjustPanning(pan) : pan inversé quand l'attaquant est l'adversaire, borné à [-64, 63]
  f591010e: (e, cpu) => {
    let p = (cpu.r[0] << 24) >> 24
    if (e.vm?.ctx.statusAnim) p = e.vm.ctx.attacker === 1 ? 63 : -64
    else if (e.vm?.ctx.attacker === 1) p = -p
    cpu.r[0] = Math.max(-64, Math.min(63, p)) & 255
  },
  // SetGpuReg(registre, valeur)
  b3b7e0cf: (e, cpu, addr) => {
    if (!e.gpuBuf) e.gpuBuf = e.literal0(addr)
    e.setGpuReg(cpu.r[0] & 255, cpu.r[1] & 0xffff)
  },
  // RequestDma3Copy(src, dest, taille, mode) : la copie est faite tout de suite (au lieu d'attendre la VBlank)
  '519ab4fd': (e, cpu) => {
    const [src, dst, size] = [cpu.r[0], cpu.r[1], cpu.r[2] & 0xffff]
    for (let i = 0; i < size; i += 2) e.mem.w16(dst + i, e.mem.r16(src + i))
    cpu.r[0] = 0
  },
  // DestroyAnimSprite(sprite)
  // CreateTask(fonction, priorité) -> numéro de la tâche
  '8bd3e74d': (e, cpu) => void (cpu.r[0] = e.spawnTask(cpu.r[0], cpu.r[1] & 255)),
  ...HLE_MONS,
  '113beda0': (e, cpu) => {
    const s = e.spriteFor(cpu.r[0])
    if (s) s.dead = true
    e.mem.w8(cpu.r[0] + 62, 0)
  }
}

import type { AnimEngine, Hle } from './animEngine'
import type { MoveAnimData } from './moveAnimTypes'
import { canonFp } from './animAliases'
import { blTargets, findCallee, romLiterals } from './romScan'

// Step 289 : les monstres dans les animations d'attaques.
// - leur image (4 bits) et leur palette sont posées dans la mémoire émulée, comme dans le jeu :
//   les vraies commandes monbg / fadetobg de la ROM peuvent alors les copier dans un fond (BG) ;
// - l'affichage relit leur état dans la mémoire : caché, semi-transparent, rotation/zoom, couleurs.

export interface MonPic {
  tiles: Uint8Array // 64x64 en tuiles 8x8, 4 bits par point (0x800 octets), comme les images du jeu
  pal: number[] // 16 couleurs BGR555 (0 : transparente)
}

export interface HwFade {
  cnt: number // BLDCNT : fonds touchés + éclaircir (2) / assombrir (3)
  from: number
  to: number
  delay: number
  frame: number
}

export interface MonState {
  hidden: boolean
  semi: boolean // objMode 1 : mélangé selon BLDALPHA
  matrix: [number, number, number, number] | null // matrice du jeu (8.8) : écran -> image
  pal: number[] | null // palette affichée si elle diffère de l'originale
}

const LOAD_PALETTE = '68f7b371'
const DRAW_BATTLER_ON_BG = '005dad04' // copie l'image d'un monstre dans un fond (appelée par monbg)
const OP_MONBG = 0x0a
const OP_CLEARMONBG = 0x0b
const OP_FADETOBG = 0x14
const LOAD_MOVE_BG = '42d48954'
const LOAD_DEFAULT_BG = 'd2f6ad5f'
const SPR = 68
const s16 = (v: number): number => (v << 16) >> 16
const isRam = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3

// Adresses tirées des commandes de script : pointeur de script (lu par presque toutes), palettes et
// images des monstres (lues par monbg, via LoadPalette et DrawBattlerOnBg).
export interface CmdGlobals {
  cmds: number[]
  scriptPtr: number
  unfaded: number
  faded: number
  monGfx: number
  monBgTasks: number // numéros des 2 tâches de fond d'un monstre (255 = aucune)
  loadMoveBg: number // LoadMoveBg : fond d'attaque -> fond 3
  loadDefaultBg: number // LoadDefaultBg : décor du combat -> fond 3 (déjà affiché par l'écran de combat : sauté)
}

export function findCmdGlobals(rom: Uint8Array, data: MoveAnimData): CmdGlobals {
  const cmds = (data.cmds ?? []).map((v) => parseInt(v, 16))
  if (cmds.length < 0x30) return { cmds: [], scriptPtr: 0, unfaded: 0, faded: 0, monGfx: 0, monBgTasks: 0, loadMoveBg: 0, loadDefaultBg: 0 }
  const count = new Map<number, number>()
  for (const c of cmds) for (const v of romLiterals(rom, c | 1, 40)) if (isRam(v)) count.set(v, (count.get(v) ?? 0) + 1)
  const scriptPtr = [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const lp = findCallee(rom, cmds[OP_MONBG], LOAD_PALETTE, 2)
  const pl = lp ? romLiterals(rom, lp | 1, 40).filter(isRam) : []
  const dr = findCallee(rom, cmds[OP_MONBG], DRAW_BATTLER_ON_BG, 3)
  const monGfx = dr ? (romLiterals(rom, dr | 1, 40).filter(isRam)[0] ?? 0) : 0
  // tâche de fondu (1re fonction donnée à CreateTask par fadetobg) : elle appelle le fondu matériel, LoadDefaultBg (petit
  // relais, empreinte partagée avec d'autres relais : reconnu ici par son adresse) et LoadMoveBg
  const task = romLiterals(rom, cmds[OP_FADETOBG] | 1, 40).find((v) => v >>> 24 === 8 && v & 1) ?? 0
  const calls = task ? blTargets(rom, task, 120) : []
  const loadMoveBg = calls.find((t) => canonFp(rom, t | 1) === LOAD_MOVE_BG) ?? 0
  const loadDefaultBg = loadMoveBg ? (calls.find((t) => canonFp(rom, t | 1) === LOAD_DEFAULT_BG) ?? 0) : 0
  return { cmds, scriptPtr, unfaded: pl[0] ?? 0, faded: pl[1] ?? 0, monGfx, monBgTasks: findMonBgTasks(rom, cmds[OP_CLEARMONBG]), loadMoveBg, loadDefaultBg }
}

// La tâche lancée par clearmonbg compare chaque numéro à 255 avant d'arrêter la tâche : « ldr rX, =table ;
// ldrb r0, [rX] ; cmp r0, #255 ».
function findMonBgTasks(rom: Uint8Array, cmd: number): number {
  const task = romLiterals(rom, cmd | 1, 120).find((v) => v >>> 24 === 8 && v & 1) ?? 0
  if (!task) return 0
  const u16 = (o: number): number => rom[o] | (rom[o + 1] << 8)
  const start = task & 0x1fffffe
  for (let p = start; p < start + 200; p += 2) {
    const h = u16(p)
    if ((h & 0xf800) !== 0x4800 || u16(p + 2) !== (0x7800 | (((h >> 8) & 7) << 3)) || u16(p + 4) !== 0x28ff) continue
    const at = ((p + 4) & ~3) + (h & 255) * 4
    const v = (u16(at) | (u16(at + 2) << 16)) >>> 0
    if (isRam(v)) return v
  }
  return 0
}

// Au début de chaque animation : palettes des monstres (sprites n° 0 et 1) et images décompressées.
export function loadMons(e: AnimEngine): void {
  const m = e.mem
  const { unfaded, monGfx } = e.g
  e.scriptBuf = e.alloc(16)
  // le jeu les met à « aucune » au début du combat : à zéro, clearmonbg arrêterait la tâche n° 0 d'une attaque
  if (e.g.monBgTasks) m.w16(e.g.monBgTasks, 0xffff)
  const gfx = monGfx ? e.alloc(0x14) : 0
  if (gfx) m.w32(monGfx, gfx)
  for (const side of [0, 1]) {
    const pic = e.mons[side]
    if (!pic) continue
    for (let i = 0; i < 16; i++) {
      const c = pic.pal[i] ?? 0
      if (unfaded) m.w16(unfaded + 0x200 + side * 32 + i * 2, c)
      if (e.palFaded) m.w16(e.palFaded + 0x200 + side * 32 + i * 2, c)
    }
    if (gfx) {
      const buf = e.alloc(0x800)
      for (let i = 0; i < 0x800; i++) m.w8(buf + i, pic.tiles[i] ?? 0)
      m.w32(gfx + 4 + side * 4, buf)
    }
  }
}

// Exécute la vraie commande de script du jeu sur une copie de ses octets.
// Renvoie faux si la commande attend (le jeu n'a pas avancé le pointeur de script) : à rejouer à l'image suivante.
export function runCmd(e: AnimEngine, c: number[]): boolean {
  const fn = e.g.cmds[c[0]]
  const p = e.g.scriptPtr
  if (!fn || !p || !e.scriptBuf) return true
  for (let i = 0; i < c.length && i < 16; i++) e.mem.w8(e.scriptBuf + i, c[i] & 255)
  e.mem.w32(p, e.scriptBuf)
  e.run(fn, [])
  return e.mem.r32(p) !== e.scriptBuf
}

// État d'un monstre lu dans son sprite du jeu.
export function monState(e: AnimEngine, side: 0 | 1): MonState {
  const m = e.mem
  const base = e.g.sprites + side * SPR
  const b1 = m.r8(base + 1)
  let matrix: MonState['matrix'] = null
  if (b1 & 1 && e.oamMatrices) {
    const o = e.oamMatrices + ((m.r8(base + 3) >> 1) & 31) * 8
    const v: [number, number, number, number] = [s16(m.r16(o)), s16(m.r16(o + 2)), s16(m.r16(o + 4)), s16(m.r16(o + 6))]
    if (v[0] * v[3] - v[1] * v[2] !== 0 && !(v[0] === 256 && v[1] === 0 && v[2] === 0 && v[3] === 256)) matrix = v
  }
  let pal: number[] | null = null
  const pic = e.mons[side]
  if (pic && e.palFaded) {
    const now = Array.from({ length: 16 }, (_, i) => m.r16(e.palFaded + 0x200 + side * 32 + i * 2))
    if (now.some((c, i) => i > 0 && c !== (pic.pal[i] ?? 0))) pal = now
  }
  return { hidden: (m.r8(base + 62) & 0x04) !== 0, semi: ((b1 >> 2) & 3) === 1, matrix, pal }
}

// Matrice du jeu (écran -> image, 8.8) -> transformation CSS (image -> écran).
export function cssMatrix(v: [number, number, number, number]): string {
  const [a, b, c, d] = v.map((n) => n / 256)
  const det = a * d - b * c
  return `matrix(${d / det}, ${-c / det}, ${-b / det}, ${a / det}, 0, 0)`
}

// Fondu matériel en cours : voile noir (assombrir) ou blanc (éclaircir) sur le fond, 0..1.
export function bgFade(e: AnimEngine): { alpha: number; white: boolean } | null {
  const f = e.hwFade
  if (!f) return null
  const steps = Math.floor(f.frame / (f.delay + 1))
  const y = f.from + Math.sign(f.to - f.from) * Math.min(Math.abs(f.to - f.from), steps)
  if (y <= 0) return null
  return { alpha: Math.min(16, y) / 16, white: ((f.cnt >> 6) & 3) === 2 }
}

// Remplacements (empreinte -> JavaScript) liés aux monstres et aux fonds d'attaques.
export const HLE_MONS: Record<string, Hle> = {
  // GetBattlerPosition(battler) : en combat simple, position = numéro du combattant
  '61323b9c': (_e, cpu) => void (cpu.r[0] = cpu.r[0] & 255),
  // BeginHardwarePaletteFade(BLDCNT, délai, début, fin, remise à zéro) : on attend la fin comme pour les fondus de palette
  '4b45f40b': (e, cpu, addr) => {
    if (!e.g.fade) e.g.fade = e.literal0(addr)
    const from = cpu.r[2] & 255
    const to = cpu.r[3] & 255
    const delay = cpu.r[1] & 255
    e.hwFade = { cnt: cpu.r[0] & 255, from, to, delay, frame: 0 }
    e.startFade(Math.abs(to - from) * (delay + 1) + 1)
  }
}

// Observateurs : notent une information puis laissent tourner le vrai code.
export const PRE: Record<string, Hle> = {
  // SetSpriteRotScale(sprite, x, y, angle) : écrit dans gOamMatrices (2e adresse RAM lue)
  '6585bf5b': (e, _cpu, addr) => {
    if (!e.oamMatrices) e.oamMatrices = ramLiterals(e, addr)[1] ?? 0
  }
}

function ramLiterals(e: AnimEngine, addr: number): number[] {
  return romLiterals(e.rom, addr | 1, 60).filter(isRam)
}

// Fondu de palette du jeu (BeginNormalPaletteFade) : les palettes choisies (bits 0-15 fonds, 16-31 sprites)
// glissent de leur couleur d'origine vers la couleur donnée, par pas de 2/16 toutes les (délai + 1) images.
export interface PalFade {
  sel: number
  y: number
  to: number
  step: number
  every: number
  wait: number
  color: number
}

function applyPalFade(e: AnimEngine, f: PalFade): void {
  const { unfaded } = e.g
  const faded = e.palFaded
  if (!unfaded || !faded) return
  const m = e.mem
  const y = Math.max(0, Math.min(16, f.y))
  for (let p = 0; p < 32; p++) {
    if (!((f.sel >>> p) & 1)) continue
    for (let i = 0; i < 16; i++) {
      const o = p * 32 + i * 2
      const c = m.r16(unfaded + o)
      let out = 0
      for (let k = 0; k < 15; k += 5) {
        const a = (c >> k) & 31
        out |= (a + ((((f.color >> k) & 31) - a) * y >> 4)) << k
      }
      m.w16(faded + o, out)
    }
  }
}

// Renvoie la durée du fondu en images (le jeu reste « occupé » pendant ce temps).
export function startPalFade(e: AnimEngine, sel: number, delay: number, from: number, to: number, color: number): number {
  const step = delay < 0 ? 2 - delay : 2
  const every = Math.max(0, delay) + 1
  const f: PalFade = { sel: sel >>> 0, y: from, to, step, every, wait: every, color: color & 0x7fff }
  e.palFade = f
  applyPalFade(e, f)
  return Math.ceil(Math.abs(to - from) / step) * every + 1
}

export function stepPalFade(e: AnimEngine): void {
  const f = e.palFade
  if (!f || --f.wait > 0) return
  f.wait = f.every
  if (f.y === f.to) {
    e.palFade = null
    return
  }
  f.y = f.y < f.to ? Math.min(f.to, f.y + f.step) : Math.max(f.to, f.y - f.step)
  applyPalFade(e, f)
}

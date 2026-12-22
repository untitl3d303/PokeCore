// Exécute un mouvement d'entrée de la ROM (le code du jeu, dans le petit émulateur) et relève image par image
// la place, la déformation et le fondu de couleur de la créature.
import type { MonTick } from './monAnim'
import { Cpu, EWRAM, Memory } from './thumb'

const SPRITE = EWRAM + 0x1000
const PALETTE = 5 // numéro de palette donné à la créature : sert à reconnaître ses fondus de couleur
const PALETTE_OFFSET = 0x100 + PALETTE * 16
const ANIM_ENDED = 0x30 // drapeaux « animation d'images / de déformation terminée »
export const MAX_TICKS = 900

const s16 = (v: number): number => (v << 16) >> 16

export interface FrameCmd {
  img: number
  duration: number
}

// Image montrée à l'instant t (la dernière reste à la fin).
function frameAt(frames: FrameCmd[], t: number): number {
  for (const f of frames) {
    if (t < f.duration) return f.img
    t -= f.duration
  }
  return frames.length ? frames[frames.length - 1].img : 0
}

/** Mouvement `fn` (adresse Thumb) lancé après `delay` images, pendant que les images `frames` défilent. */
export function runMonAnim(rom: Uint8Array, fn: number, delay: number, frames: FrameCmd[]): { ticks: MonTick[]; ended: boolean } {
  const mem = new Memory(rom)
  const cpu = new Cpu(mem)
  let affine = [256, 0, 0, 256]
  let coeff = 0
  let color = 0
  cpu.hook = (addr) => {
    if (mem.r16(addr) === 0xdf0f) {
      // ObjAffineSet : mêmes calculs que le BIOS, sur la première case
      const src = cpu.r[0]
      const sx = s16(mem.r16(src))
      const sy = s16(mem.r16(src + 2))
      const ang = ((mem.r16(src + 4) >> 8) * 2 * Math.PI) / 256
      const sin = Math.round(Math.sin(ang) * 16384)
      const cos = Math.round(Math.cos(ang) * 16384)
      affine = [s16((sx * cos) >> 14), s16(-(sx * sin) >> 14), s16((sy * sin) >> 14), s16((sy * cos) >> 14)]
    } else if (cpu.r[0] === PALETTE_OFFSET && cpu.r[1] === 16 && cpu.r[2] <= 16) {
      coeff = cpu.r[2]
      color = cpu.r[3] & 0x7fff
    }
    return false
  }
  const x = 120
  const y = 64
  mem.w16(SPRITE + 32, x)
  mem.w16(SPRITE + 34, y)
  mem.w8(SPRITE + 5, PALETTE << 4)
  mem.w16(SPRITE + 48, 1) // data[1] : pas de miroir (écran de combat)
  mem.w32(SPRITE + 28, fn)
  const total = frames.reduce((n, f) => n + f.duration, 0)
  const ticks: MonTick[] = []
  let ended = false
  for (let t = 0; t < MAX_TICKS; t++) {
    if (!ended && t >= delay) {
      mem.w8(SPRITE + 63, t >= total ? ANIM_ENDED : 0x20)
      const cb = mem.r32(SPRITE + 28)
      if (mem.r16(cb & ~1) === 0x4770) ended = true // « bx lr » : la fonction vide, le mouvement est fini
      else cpu.call(cb, [SPRITE])
    }
    if (ended && t >= total) {
      ticks.push([frameAt(frames, t), 0, 0, 256, 0, 0, 256, 0, color, 0]) // au repos
      break
    }
    const deformed = !ended && (mem.r8(SPRITE + 1) & 3) !== 0
    const m = deformed ? affine : [256, 0, 0, 256]
    const dx = s16(mem.r16(SPRITE + 32)) - x + s16(mem.r16(SPRITE + 36))
    const dy = s16(mem.r16(SPRITE + 34)) - y + s16(mem.r16(SPRITE + 38))
    const hidden = mem.r8(SPRITE + 62) & 0x04 ? 1 : 0
    ticks.push([frameAt(frames, t), ended ? 0 : dx, ended ? 0 : dy, m[0], m[1], m[2], m[3], ended ? 0 : coeff, color, ended ? 0 : hidden])
  }
  return { ticks, ended }
}

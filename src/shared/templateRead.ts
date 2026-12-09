import type { AffineFrame, AnimFrame, SpriteTemplate } from './moveAnimTypes'
import { fingerprintRom } from './fingerprint'

// Lecture d'un modèle de sprite (struct SpriteTemplate du jeu) directement dans la ROM.
const BASE = 0x08000000
const SHAPES: number[][][] = [
  [[8, 8], [16, 16], [32, 32], [64, 64]],
  [[16, 8], [32, 8], [32, 16], [64, 32]],
  [[8, 16], [8, 32], [16, 32], [32, 64]]
]


interface R {
  rom: Uint8Array
  u8: (o: number) => number
  u16: (o: number) => number
  u32: (o: number) => number
  isPtr: (v: number) => boolean
  off: (v: number) => number
}

function reader(rom: Uint8Array): R {
  const u8 = (o: number): number => (o >= 0 && o < rom.length ? rom[o] : 0)
  const u16 = (o: number): number => u8(o) | (u8(o + 1) << 8)
  return {
    rom,
    u8,
    u16,
    u32: (o) => (u16(o) | (u16(o + 2) << 16)) >>> 0,
    isPtr: (v) => v >= BASE && v < BASE + rom.length,
    off: (v) => v - BASE
  }
}

function readFrames(r: R, ptr: number): AnimFrame[] {
  const out: AnimFrame[] = []
  let o = r.off(ptr)
  for (let n = 0; n < 64; n++, o += 4) {
    const t = r.u16(o)
    if (t === 0xffff) break // fin
    if (t === 0xfffe) {
      out.push({ jump: r.u16(o + 2) })
      break
    }
    if (t === 0xfffd) {
      out.push({ loop: r.u16(o + 2) })
      continue
    }
    const b = r.u8(o + 2) // durée sur 6 bits, puis miroir horizontal et vertical
    out.push({ img: t, dur: b & 63, h: (b & 64) !== 0, v: (b & 128) !== 0 })
  }
  return out
}

function readAffine(r: R, ptr: number): AffineFrame[] {
  const out: AffineFrame[] = []
  let o = r.off(ptr)
  for (let n = 0; n < 64; n++, o += 8) {
    const t = r.u16(o)
    if (t === 0x7fff) {
      out.push({ end: true })
      break
    }
    if (t === 0x7ffe) {
      out.push({ jump: r.u16(o + 2) })
      break
    }
    if (t === 0x7ffd) {
      out.push({ loop: r.u16(o + 2) })
      continue
    }
    const s16 = (v: number): number => (v & 0x8000 ? v - 0x10000 : v)
    const rot = r.u8(o + 4)
    out.push({ x: s16(t), y: s16(r.u16(o + 2)), rot: rot & 0x80 ? rot - 256 : rot, dur: r.u8(o + 5) })
  }
  return out
}

function readTemplateR(r: R, p: number): SpriteTemplate | null {
  const oamPtr = r.u32(p + 4)
  const animsPtr = r.u32(p + 8)
  const cb = r.u32(p + 20)
  if (!r.isPtr(oamPtr) || !r.isPtr(animsPtr) || (cb & 1) !== 1 || !r.isPtr(cb - 1)) return null
  const oam = r.off(oamPtr)
  const shape = (r.u16(oam) >> 14) & 3
  const size = (r.u16(oam + 2) >> 14) & 3
  const dims = SHAPES[shape]?.[size]
  if (!dims) return null
  const anims: AnimFrame[][] = []
  for (let i = 0; i < 8; i++) {
    const a = r.u32(r.off(animsPtr) + i * 4)
    if (!r.isPtr(a) || (a & 3) !== 0 || r.off(a) === r.off(animsPtr)) break
    const frames = readFrames(r, a)
    if (frames.length === 0) break
    anims.push(frames)
  }
  const affine: AffineFrame[][] = []
  const affPtr = r.u32(p + 16)
  if (r.isPtr(affPtr)) {
    for (let i = 0; i < 8; i++) {
      const a = r.u32(r.off(affPtr) + i * 4)
      if (!r.isPtr(a) || (a & 3) !== 0) break
      affine.push(readAffine(r, a))
    }
  }
  return {
    tile: r.u16(p),
    pal: r.u16(p + 2),
    w: dims[0],
    h: dims[1],
    anims,
    affine,
    cb: fingerprintRom(r.rom, cb),
    cbAddr: (cb - 1).toString(16),
    blend: ((r.u16(oam) >> 10) & 3) === 1 // objMode « semi-transparent » : mélangé selon BLDALPHA
  }
}


export function readTemplateRom(rom: Uint8Array, p: number): SpriteTemplate | null {
  return readTemplateR(reader(rom), p)
}

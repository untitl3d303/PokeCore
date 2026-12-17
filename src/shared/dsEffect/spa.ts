// Fichier de particules DS (« SPA », version 12_1) -> réglages des émetteurs et textures en RGBA (logique pure).
// En-tête 0x20, puis les ressources (en-tête 0x58 + blocs facultatifs selon les drapeaux), puis les textures.
// Valeurs en virgule fixe gardées telles quelles (4096 = 1).

export interface ScaleAnim { start: number; mid: number; end: number; in: number; out: number; loop: boolean }
export interface ColorAnim { start: number; end: number; in: number; peak: number; out: number; randomStart: boolean; loop: boolean; interpolate: boolean }
export interface AlphaAnim { start: number; mid: number; end: number; randomRange: number; loop: boolean; in: number; out: number }
export interface TexAnim { textures: number[]; step: number; randomStart: boolean; loop: boolean }
export interface ChildRes {
  hasBehaviors: boolean; hasScaleAnim: boolean; hasAlphaAnim: boolean; rotationType: number; followEmitter: boolean; useChildColor: boolean
  drawType: number; polygonRotAxis: number; polygonReferencePlane: number
  randomInitVelMag: number; endScale: number; lifeTime: number; velocityRatio: number; scaleRatio: number; color: number
  emissionCount: number; emissionDelay: number; emissionInterval: number; texture: number
  repeatShiftS: number; repeatShiftT: number; flipS: boolean; flipT: boolean; dirFromPosition: boolean
}
export type Behavior =
  | { kind: 'gravity'; x: number; y: number; z: number }
  | { kind: 'random'; x: number; y: number; z: number; interval: number }
  | { kind: 'magnet'; x: number; y: number; z: number; force: number }
  | { kind: 'spin'; angle: number; axis: number }
  | { kind: 'collision'; y: number; elasticity: number; bounce: boolean }
  | { kind: 'convergence'; x: number; y: number; z: number; force: number }

export interface SpaResource {
  emissionType: number; drawType: number; emissionAxis: number; hasRotation: boolean; randomInitAngle: boolean
  autoTerminate: boolean; followEmitter: boolean; polygonRotAxis: number; polygonReferencePlane: number
  randomLoopOffset: boolean; drawChildrenFirst: boolean; hideParent: boolean; relativeToBasePos: boolean
  basePos: [number, number, number]; emissionCount: number; radius: number; length: number; axis: [number, number, number]
  color: number; initVelPositionAmplifier: number; initVelAxisAmplifier: number; baseScale: number; aspectRatio: number
  startDelay: number; minRotation: number; maxRotation: number; initAngle: number; emitterLifeTime: number; particleLifeTime: number
  scaleVariance: number; lifeTimeVariance: number; velocityVariance: number; emissionInterval: number; baseAlpha: number
  airResistance: number; texture: number; loopTime: number; dirStretch: number; repeatShiftS: number; repeatShiftT: number
  scaleAnimDir: number; dirFromPosition: boolean; flipS: boolean; flipT: boolean; polygonX: number; polygonY: number
  scaleAnim?: ScaleAnim; colorAnim?: ColorAnim; alphaAnim?: AlphaAnim; texAnim?: TexAnim; child?: ChildRes
  behaviors: Behavior[]
}

export interface SpaTexture {
  w: number
  h: number
  rgba: Uint8Array
  repeatS: boolean; repeatT: boolean; flipS: boolean; flipT: boolean // répétition (et en miroir) hors de [0, 1]
}

export interface Spa { resources: SpaResource[]; textures: SpaTexture[] }

const bit = (v: number, at: number): boolean => ((v >>> at) & 1) === 1
const bits = (v: number, at: number, n: number): number => (v >>> at) & ((1 << n) - 1)

export function parseSpa(b: Uint8Array): Spa {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== ' APS' || String.fromCharCode(b[4], b[5], b[6], b[7]) !== '12_1') throw new Error('pas un fichier de particules 12_1')
  const u8 = (o: number): number => dv.getUint8(o)
  const u16 = (o: number): number => dv.getUint16(o, true)
  const s16 = (o: number): number => dv.getInt16(o, true)
  const u32 = (o: number): number => dv.getUint32(o, true)
  const s32 = (o: number): number => dv.getInt32(o, true)
  const v32 = (o: number): [number, number, number] => [s32(o), s32(o + 4), s32(o + 8)]
  const nRes = u16(8)
  const nTex = u16(10)
  let o = 0x20
  const resources: SpaResource[] = []
  for (let i = 0; i < nRes; i++) {
    const f = u32(o)
    const w48 = u32(o + 0x48)
    const w4c = u32(o + 0x4c)
    const r: SpaResource = {
      emissionType: bits(f, 0, 4), drawType: bits(f, 4, 2), emissionAxis: bits(f, 6, 2), hasRotation: bit(f, 12), randomInitAngle: bit(f, 13),
      autoTerminate: bit(f, 14), followEmitter: bit(f, 15), polygonRotAxis: bits(f, 17, 2), polygonReferencePlane: bits(f, 19, 1),
      randomLoopOffset: bit(f, 20), drawChildrenFirst: bit(f, 21), hideParent: bit(f, 22), relativeToBasePos: bit(f, 23),
      basePos: v32(o + 4), emissionCount: s32(o + 0x10), radius: s32(o + 0x14), length: s32(o + 0x18),
      axis: [s16(o + 0x1c), s16(o + 0x1e), s16(o + 0x20)], color: u16(o + 0x22),
      initVelPositionAmplifier: s32(o + 0x24), initVelAxisAmplifier: s32(o + 0x28), baseScale: s32(o + 0x2c), aspectRatio: s16(o + 0x30),
      startDelay: u16(o + 0x32), minRotation: s16(o + 0x34), maxRotation: s16(o + 0x36), initAngle: u16(o + 0x38),
      emitterLifeTime: u16(o + 0x3c), particleLifeTime: u16(o + 0x3e), scaleVariance: u8(o + 0x40), lifeTimeVariance: u8(o + 0x41),
      velocityVariance: u8(o + 0x42), emissionInterval: u8(o + 0x44), baseAlpha: u8(o + 0x45), airResistance: u8(o + 0x46), texture: u8(o + 0x47),
      loopTime: bits(w48, 0, 8), dirStretch: bits(w48, 8, 16), repeatShiftS: bits(w48, 24, 2), repeatShiftT: bits(w48, 26, 2),
      scaleAnimDir: bits(w48, 28, 3), dirFromPosition: bit(w48, 31), flipS: bit(w4c, 0), flipT: bit(w4c, 1),
      polygonX: s16(o + 0x50), polygonY: s16(o + 0x52), behaviors: []
    }
    o += 0x58
    if (bit(f, 8)) {
      r.scaleAnim = { start: s16(o), mid: s16(o + 2), end: s16(o + 4), in: u8(o + 6), out: u8(o + 7), loop: bit(u16(o + 8), 0) }
      o += 12
    }
    if (bit(f, 9)) {
      const g = u16(o + 8)
      r.colorAnim = { start: u16(o), end: u16(o + 2), in: u8(o + 4), peak: u8(o + 5), out: u8(o + 6), randomStart: bit(g, 0), loop: bit(g, 1), interpolate: bit(g, 2) }
      o += 12
    }
    if (bit(f, 10)) {
      const a = u16(o)
      const c = u16(o + 2)
      r.alphaAnim = { start: bits(a, 0, 5), mid: bits(a, 5, 5), end: bits(a, 10, 5), randomRange: bits(c, 0, 8), loop: bit(c, 8), in: u8(o + 4), out: u8(o + 5) }
      o += 8
    }
    if (bit(f, 11)) {
      const w = u32(o + 8)
      const count = bits(w, 0, 8)
      r.texAnim = { textures: [...b.subarray(o, o + Math.min(8, count))], step: bits(w, 8, 8), randomStart: bit(w, 16), loop: bit(w, 17) }
      o += 12
    }
    if (bit(f, 16)) {
      const g = u16(o)
      const w = u32(o + 16)
      r.child = {
        hasBehaviors: bit(g, 0), hasScaleAnim: bit(g, 1), hasAlphaAnim: bit(g, 2), rotationType: bits(g, 3, 2), followEmitter: bit(g, 5),
        useChildColor: bit(g, 6), drawType: bits(g, 7, 2), polygonRotAxis: bits(g, 9, 2), polygonReferencePlane: bits(g, 11, 1),
        randomInitVelMag: s16(o + 2), endScale: s16(o + 4), lifeTime: u16(o + 6), velocityRatio: u8(o + 8), scaleRatio: u8(o + 9),
        color: u16(o + 10), emissionCount: u8(o + 12), emissionDelay: u8(o + 13), emissionInterval: u8(o + 14), texture: u8(o + 15),
        repeatShiftS: bits(w, 0, 2), repeatShiftT: bits(w, 2, 2), flipS: bit(w, 4), flipT: bit(w, 5), dirFromPosition: bit(w, 6)
      }
      o += 20
    }
    if (bit(f, 24)) (r.behaviors.push({ kind: 'gravity', x: s16(o), y: s16(o + 2), z: s16(o + 4) }), (o += 8))
    if (bit(f, 25)) (r.behaviors.push({ kind: 'random', x: s16(o), y: s16(o + 2), z: s16(o + 4), interval: u16(o + 6) }), (o += 8))
    if (bit(f, 26)) (r.behaviors.push({ kind: 'magnet', x: s32(o), y: s32(o + 4), z: s32(o + 8), force: s16(o + 12) }), (o += 16))
    if (bit(f, 27)) (r.behaviors.push({ kind: 'spin', angle: u16(o), axis: u16(o + 2) }), (o += 4))
    if (bit(f, 28)) (r.behaviors.push({ kind: 'collision', y: s32(o), elasticity: s16(o + 4), bounce: bits(u16(o + 6), 0, 2) === 1 }), (o += 8))
    if (bit(f, 29)) (r.behaviors.push({ kind: 'convergence', x: s32(o), y: s32(o + 4), z: s32(o + 8), force: s16(o + 12) }), (o += 16))
    resources.push(r)
  }
  if (o !== u32(0x18)) throw new Error(`particules : ressources lues jusqu'à ${o}, textures annoncées à ${u32(0x18)}`)
  // Textures : en-tête 0x20, image, palette ; une texture « partagée » reprend l'image d'une autre.
  const starts: number[] = []
  for (let i = 0; i < nTex; i++) {
    starts.push(o)
    o += u32(o + 0x1c)
  }
  const textures = starts.map((t) => {
    const p = u32(t + 4)
    const src = bit(p, 17) ? starts[bits(p, 18, 8)] : t
    const fmt = bits(p, 0, 4)
    const w = 8 << bits(p, 4, 4)
    const h = 8 << bits(p, 8, 4)
    const pal = b.subarray(t + u32(t + 0xc), t + u32(t + 0xc) + u32(t + 0x10))
    const rgba = decodeTexture(fmt, w, h, b.subarray(src + 0x20, src + 0x20 + u32(src + 8)), pal, bit(p, 16))
    return { w, h, rgba, repeatS: bit(p, 12), repeatT: bit(p, 13), flipS: bit(p, 14), flipT: bit(p, 15) }
  })
  return { resources, textures }
}

const c5 = (v: number): number => (v << 3) | (v >> 2)

/** Texture DS -> RGBA. Formats : 1 A3I5, 2 4 couleurs, 3 16 couleurs, 4 256 couleurs, 6 A5I3, 7 couleurs directes. */
export function decodeTexture(fmt: number, w: number, h: number, data: Uint8Array, pal: Uint8Array, color0Clear: boolean): Uint8Array {
  const out = new Uint8Array(w * h * 4)
  const put = (i: number, c: number, a: number): void => {
    out[i * 4] = c5(c & 31)
    out[i * 4 + 1] = c5((c >> 5) & 31)
    out[i * 4 + 2] = c5((c >> 10) & 31)
    out[i * 4 + 3] = a
  }
  const pc = (k: number): number => (k * 2 + 1 < pal.length ? pal[k * 2] | (pal[k * 2 + 1] << 8) : 0)
  const n = w * h
  for (let i = 0; i < n; i++) {
    switch (fmt) {
      case 1: {
        const v = data[i] ?? 0
        const a = v >> 5
        put(i, pc(v & 31), Math.round((((a << 2) | (a >> 1)) * 255) / 31))
        break
      }
      case 6: {
        const v = data[i] ?? 0
        put(i, pc(v & 7), Math.round(((v >> 3) * 255) / 31))
        break
      }
      case 2:
      case 3:
      case 4: {
        const bpp = fmt === 2 ? 2 : fmt === 3 ? 4 : 8
        const per = 8 / bpp
        const k = ((data[Math.floor(i / per)] ?? 0) >> ((i % per) * bpp)) & ((1 << bpp) - 1)
        put(i, pc(k), k === 0 && color0Clear ? 0 : 255)
        break
      }
      case 7: {
        const v = (data[i * 2] ?? 0) | ((data[i * 2 + 1] ?? 0) << 8)
        put(i, v, v & 0x8000 ? 255 : 0)
        break
      }
      default:
        throw new Error(`format de texture non géré : ${fmt}`)
    }
  }
  return out
}

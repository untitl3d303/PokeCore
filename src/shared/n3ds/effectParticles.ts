// Particules « SPBD » (bibliothèque d'effets de la console) : un jeu d'émetteurs et sa section de textures.
// Champs relevés en comparant les 15 930 émetteurs de a/0/8/7 ; ceux qui ne sont pas lus sont listés dans la doc.
import { decodePixels } from './gfTexture'
import type { BlendMode, Emitter, ParticleSet } from './effectTypes'
import type { Texture, Vec3, Vec4 } from './types'

export const SPBD_MAGIC = 0x44425053

/** code de texture de la bibliothèque -> code de texture GF (établi sur image ; 20, 22, 24, 25, 27 supposés) */
const FORMATS: Record<number, number> = {
  18: 0x2b, 19: 0x2a, 20: 0x29, 21: 0x29, 22: 0x27, 23: 0x26, 24: 0x25, 25: 0x26, 26: 0x23, 27: 0x17, 28: 0x16, 29: 0x04, 30: 0x03, 31: 0x02
}

export function parseParticles(bytes: Uint8Array): ParticleSet {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u = (at: number): number => view.getUint32(at, true)
  if (u(0) !== SPBD_MAGIC) throw new Error('particules SPBD : magique absente')
  const names = u(0x10)
  const textureSection = u(0x14)
  const count = u(0x58)
  const table = u(0x5c)
  const text = (at: number): string => {
    let s = ''
    for (let i = at; i < bytes.length && bytes[i]; i++) s += String.fromCharCode(bytes[i])
    return s
  }
  const textures: Record<string, Texture> = {}
  const emitters: Emitter[] = []
  for (let n = 0; n < count; n++) {
    const at = u(table + n * 8)
    const f = (k: number): number => {
      const v = view.getFloat32(at + k, true)
      return Number.isFinite(v) ? v : 0
    }
    const i = (k: number): number => view.getInt32(at + k, true)
    const vec = (k: number): Vec3 => [f(k), f(k + 4), f(k + 8)]
    const rgba = (k: number): Vec4 => [f(k), f(k + 4), f(k + 8), f(k + 12)]
    // 0x428 et 0x42c : genre de chaque couleur ; 2 = animée par les trois clés, sinon la première seule (établi :
    // les clés des autres sont restées aux valeurs par défaut)
    const keys = (k: number, kind: number): [Vec4, Vec4, Vec4] => (i(kind) === 2 ? [rgba(k), rgba(k + 16), rgba(k + 32)] : [rgba(k), rgba(k), rgba(k)])

    let texture: string | null = null
    const width = view.getUint16(at + 0x40, true)
    const height = view.getUint16(at + 0x42, true)
    const format = FORMATS[i(0xac)]
    const size = u(at + 0xb0)
    const offset = textureSection + u(at + 0xb4)
    if (width && height && format !== undefined && size && offset + size <= bytes.length) {
      const name = `t${offset.toString(16)}`
      if (!textures[name]) {
        const rgba = decodePixels(bytes.subarray(offset, offset + size), width, height, format)
        // sans canal alpha (ETC1, RGB), la clarté en tient lieu : sinon le fond noir se dessine en rectangle
        if (format === 0x2a || format === 0x03 || format === 0x02) for (let p = 0; p < rgba.length; p += 4) rgba[p + 3] = Math.max(rgba[p], rgba[p + 1], rgba[p + 2])
        textures[name] = { name, width, height, format, rgba }
      }
      texture = name
    }
    // seconde texture (même descripteur, 0x7c plus loin) : un grain d'opacité qui découpe les auras ; ses réglages
    // (0x3f0 défilement, 0x40c échelle) sont supposés
    let mask: Emitter['mask']
    const maskWidth = view.getUint16(at + 0xbc, true)
    const maskHeight = view.getUint16(at + 0xbe, true)
    const maskFormat = FORMATS[i(0x128)]
    const maskSize = u(at + 0x12c)
    const maskAt = textureSection + u(at + 0x130)
    if (maskWidth && maskHeight && maskFormat !== undefined && maskSize && maskAt + maskSize <= bytes.length) {
      const name = `m${maskAt.toString(16)}`
      textures[name] ??= { name, width: maskWidth, height: maskHeight, format: maskFormat, rgba: decodePixels(bytes.subarray(maskAt, maskAt + maskSize), maskWidth, maskHeight, maskFormat) }
      mask = { texture: name, scale: [f(0x40c) || 1, f(0x410) || 1], scroll: f(0x3f0) }
    }
    const columns = Math.max(1, Math.round(1 / (f(0x368) || 1)))
    const rows = Math.max(1, Math.round(1 / (f(0x36c) || 1)))
    const length = Math.min(32, view.getUint16(at + 0x342, true))
    const sheet = Array.from({ length }, (_, k) => bytes[at + 0x344 + k]).filter((v) => v < columns * rows)
    const duration = u(at + 0x2cc)
    const blend: BlendMode = i(0x244) === 1 ? 'add' : i(0x244) === 2 ? 'subtract' : 'alpha'
    emitters.push({
      name: text(names + u(at + 0x38)),
      blend,
      texture,
      mask,
      rate: Math.max(0, f(0x2c4)),
      start: Math.max(0, i(0x2c8)),
      duration: duration >= 0x7fffffff ? Infinity : Math.max(1, duration),
      interval: Math.max(1, i(0x2d0)),
      life: Math.max(1, i(0x31c)),
      lifeRandom: Math.max(0, i(0x320)),
      shape: i(0x250),
      radius: vec(0x254),
      offset: [f(0x1b4), f(0x1c4), f(0x1d4)],
      speed: f(0x2dc),
      speedRandom: f(0x2e0),
      direction: vec(0x2e4),
      directionSpeed: f(0x2f0),
      drag: f(0x300),
      gravity: vec(0x304),
      colors: keys(0x430, 0x428),
      colorTimes: [i(0x490) / 100, i(0x498) / 100, i(0x4a0) / 100],
      colors2: keys(0x460, 0x42c),
      alpha: [f(0x4bc), f(0x4c0), f(0x4c4)],
      alphaTimes: [i(0x4c8) / 100, i(0x4cc) / 100],
      size: [f(0x4e4), f(0x4e8)],
      scaleStart: [f(0x4ec), f(0x4f0)],
      scaleRise: [f(0x4f4), f(0x4f8)],
      scaleEnd: [f(0x4fc), f(0x500)],
      scaleTimes: [i(0x4d8) / 100, i(0x4dc) / 100],
      aligned: i(0x328) === 3,
      // 2 : couchée à plat (les « _xz », sols et ombres)
      flat: i(0x328) === 2,
      rotation: f(0x510),
      rotationRandom: f(0x51c),
      spin: f(0x528),
      spinRandom: f(0x534),
      columns,
      rows,
      frames: sheet,
      repeat: [Math.min(8, Math.max(1, f(0x368))), Math.min(8, Math.max(1, f(0x36c)))]
    })
  }
  return { name: text(names), emitters, textures }
}

// Le fond du Monde Distorsion : le ciel fixe de la console et ses nuées qui tournent. Les neuf fiches de nuées sont
// retrouvées dans le code par leur forme.
import type { DwCloud, DwSky } from '../../../shared/distortion'
import { encodePngRgba } from '../../pngRgba'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { readPalette, tilesToIndexed } from '../ndsSprites'
import { colorize, readNcer, readNcgr, renderCell } from './gen4Gfx'

const ARCHIVE = 'data/tw_arc_etc.narc'
const SCREEN_H = 192 // le fond fait 256 de haut, l'écran n'en montre que le haut
const COUNT = 9
const SIZE = 48
const KINDS = 7 // images de nuées : découpage, pixels, animation à partir du fichier 3 ; couleurs après
const CANVAS = 256
const TICKS = 30 // pas par seconde de la console

function screenPng(files: Buffer[]): string {
  const [chars, colors, screen] = files.map((f) => unpacked(f))
  const gfx = readNcgr(chars)
  const deep = chars.readUInt32LE(28) === 4 // 256 couleurs
  const pal = readPalette(colors)
  const [w, h] = [screen.readUInt16LE(24), screen.readUInt16LE(26)]
  const shown = Math.min(h, SCREEN_H)
  const rgba = Buffer.alloc(w * shown * 4)
  const size = deep ? 64 : 32
  for (let row = 0; row < shown / 8; row++)
    for (let col = 0; col < w / 8; col++) {
      const e = screen.readUInt16LE(36 + (row * (w / 8) + col) * 2)
      const raw = gfx.data.subarray((e & 0x3ff) * size, ((e & 0x3ff) + 1) * size)
      if (raw.length < size) continue
      const px = deep ? raw : tilesToIndexed(raw, 8, 8)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const i = px[(e & 0x800 ? 7 - y : y) * 8 + (e & 0x400 ? 7 - x : x)]
          const p = ((deep ? 0 : (e >> 12) * 16) + i) * 4
          const at = ((row * 8 + y) * w + col * 8 + x) * 4
          rgba.set(pal.subarray(p, p + 3), at)
          rgba[at + 3] = 255
        }
    }
  return encodePngRgba(w, shown, rgba).toString('base64')
}

/** Image d'une nuée et sa taille ; null si elle ne dessine rien. */
function cloudPng(files: Buffer[], kind: number): string | null {
  const blob = unpacked(files[3 + kind * 3])
  const ncer = readNcer(blob)
  const px = renderCell(ncer, 0, readNcgr(files[4 + kind * 3]).data, CANVAS, CANVAS)
  // banque de couleurs : celle du premier morceau
  const cells = 24 + blob.readUInt32LE(28)
  const stride = blob.readUInt16LE(26) & 1 ? 16 : 8
  const oam = cells + blob.readUInt16LE(24) * stride + blob.readUInt32LE(cells + 4)
  const bank = blob.readUInt16LE(oam + 4) >> 12
  const { rgba } = colorize(px, CANVAS, readPalette(files[3 + KINDS * 3]), bank)
  return rgba.some((v, i) => i % 4 === 3 && v) ? encodePngRgba(CANVAS, CANVAS, Buffer.from(rgba)).toString('base64') : null
}

type Template = Omit<DwCloud, 'image'> & { image: number }

function templates(rom: NdsRom): Template[] {
  for (let o = 0; o < overlayCount(rom); o++) {
    const c = readOverlay(rom, o)
    for (let p = 0; p + COUNT * SIZE <= c.length; p += 4) {
      const out: Template[] = []
      for (let k = 0; k < COUNT; k++) {
        const w = (i: number): number => c.readInt32LE(p + k * SIZE + i * 4)
        const scale = w(9)
        if (!(w(0) >= 0 && w(0) < KINDS && w(1) >= 0 && w(1) < 4 && w(4) >= 0 && w(4) <= 512 && w(8) === 0 && w(10) === scale && w(11) === scale && scale >= 4096 && scale <= 8192 && w(6) >= 0 && w(6) <= 256 * 4096 && w(7) >= 0 && w(7) <= 192 * 4096)) break
        out.push({ image: w(0), start: w(2) / 4096, tilt: w(3) / 4096, radius: w(4), speed: (w(5) / 4096) * TICKS, x: w(6) / 4096, y: w(7) / 4096, scale: scale / 4096 })
      }
      if (out.length === COUNT) return out
    }
  }
  return []
}

const cache = new WeakMap<NdsRom, DwSky>()

export function distortionSky(rom: NdsRom): DwSky {
  let sky = cache.get(rom)
  if (sky) return sky
  const files = rom.narc(ARCHIVE)
  const images = Array.from({ length: KINDS }, (_, k) => cloudPng(files, k))
  const clouds = templates(rom).flatMap((t) => (images[t.image] ? [t] : []))
  cache.set(rom, (sky = { png: screenPng(files), images: images.map((i) => i ?? ''), clouds }))
  return sky
}

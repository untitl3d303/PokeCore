// HeartGold : images et tables des entrées en combat spéciales (légendaires, Team Rocket, Kimono Girls, Red).
import { ROCKET_OPENINGS } from '../../../shared/gen4Encounter/hg/rocket'
import type { BirdTable } from '../../../shared/gen4Encounter/hg/legend'
import type { EncounterTables, HgTables } from '../../../shared/gen4Encounter'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { canvas, cellImage, chars, cssColor, cut, drawScreen, fill, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { EncounterArt, Placed } from '../gen4/gen4Encounter'

// ----- Tables du code -----

/** 16 positions de caméra de 12 octets à la distance normale du terrain ; juste avant, les réglages des deux oiseaux. */
function findCameras(b: Buffer): { camera: EncounterTables['camera']; birds: BirdTable[] } | null {
  for (let at = 40; at + 192 <= b.length; at += 2) {
    let i = 0
    while (i < 16 && b.readUInt32LE(at + i * 12) === 0x29aec1) i++
    if (i < 16) continue
    const camera = Array.from({ length: 16 }, (_, k) => {
      const o = at + k * 12
      return { pitch: (0x10000 - b.readUInt16LE(o + 4)) & 0xffff, yaw: b.readUInt16LE(o + 6), fov: b.readUInt16LE(o + 8), delay: b.readUInt16LE(o + 10) }
    })
    const birds = [at - 40, at - 20].map((o): BirdTable => ({
      steps: b[o], wait: b[o + 1], diveSteps: b[o + 2], fade: b[o + 3],
      fov: b.readInt32LE(o + 4), distance: b.readInt32LE(o + 8) / 4096, speed: b.readInt32LE(o + 12) / 4096,
      blur: [b.readUInt16LE(o + 16), b.readUInt16LE(o + 18)]
    }))
    if (birds.every((p) => p.steps > 0 && p.distance < 0)) return { camera, birds }
  }
  return null
}

/** Six lignes de 8 mots : tous les logos finissent au milieu de l'écran (128, 100). */
function findBalls(b: Buffer): EncounterTables['balls'] | null {
  for (let at = 0; at + 192 <= b.length; at += 4) {
    let i = 0
    while (i < 6 && b.readInt32LE(at + i * 32 + 4) === 128 * 4096 && b.readInt32LE(at + i * 32 + 16) === 100 * 4096) i++
    if (i < 6) continue
    return Array.from({ length: 6 }, (_, k) => {
      const o = at + k * 32
      const n = (j: number): number => b.readInt32LE(o + j * 4)
      return { x: n(0) / 4096, endX: n(1) / 4096, vx: n(2) / 4096, y: n(3) / 4096, endY: n(4) / 4096, vy: n(5) / 4096, delay: n(6), rot: n(7) }
    })
  }
  return null
}

/** Cinq fiches de 8 octets : palette, dessin, cellules et animation qui se suivent, puis le numéro du dresseur. */
function findBosses(b: Buffer): number[] | null {
  for (let at = 0; at + 40 <= b.length; at += 4) {
    const rows = [0, 1, 2, 3, 4].map((k) => at + k * 8)
    if (rows.every((o) => b[o] > 0 && [1, 2, 3].every((d) => b[o + d] === b[o] + d) && b.readUInt32LE(o + 4) > 255 && b.readUInt32LE(o + 4) < 1000))
      return rows.map((o) => b[o])
  }
  return null
}

interface Found {
  camera: EncounterTables['camera']
  birds: BirdTable[]
  balls: EncounterTables['balls']
  bosses: number[]
}

const found = new WeakMap<NdsRom, Found>()

function findTables(rom: NdsRom): Found {
  const known = found.get(rom)
  if (known) return known
  let cameras: ReturnType<typeof findCameras> = null
  let balls: EncounterTables['balls'] | null = null
  let bosses: number[] | null = null
  for (let i = 0; i < overlayCount(rom) && !(cameras && balls && bosses); i++) {
    const b = readOverlay(rom, i)
    cameras ??= findCameras(b)
    // les logos des sbires sont rangés avec les fiches des chefs
    const rows: number[] | null = bosses ? null : findBosses(b)
    if (rows) (bosses = rows), (balls = findBalls(b))
  }
  if (!cameras || !balls || !bosses) throw new Error('tables des entrées en combat spéciales absentes')
  const out = { ...cameras, balls, bosses }
  found.set(rom, out)
  return out
}

export const specialTables = (rom: NdsRom): HgTables => {
  const { camera, birds, balls } = findTables(rom)
  return { camera, birds, balls }
}

// ----- Images -----

const KINDS: Record<number, string> = { 3: 'RLCN', 12: 'RECN', 156: 'RGCN', 168: 'RCSN', 215: 'RLCN', 216: 'RGCN', 217: 'RCSN', 222: 'RLCN' }
const archives = new WeakMap<NdsRom, Buffer[]>()

/** L'archive des entrées en combat, sans nom dans HeartGold : reconnue à son nombre de fichiers et à leurs types. */
function archive(rom: NdsRom): Buffer[] {
  const known = archives.get(rom)
  if (known) return known
  for (const [path, [start]] of rom.files) {
    if (!path.startsWith('a/')) continue
    const head = rom.read(start, 0x1c)
    if (head.toString('latin1', 0, 4) !== 'NARC' || head.readUInt16LE(0x18) !== 242) continue
    const arc = rom.narc(path)
    if (!Object.entries(KINDS).every(([i, kind]) => unpacked(arc[Number(i)]).toString('latin1', 0, 4) === kind)) continue
    archives.set(rom, arc)
    return arc
  }
  throw new Error('images des entrées en combat absentes')
}

const centred = (img: Img): Placed => ({ ...img, x: -img.width >> 1, y: -img.height >> 1 })

export function specialArt(rom: NdsRom, effect: number, _female: boolean): EncounterArt {
  const images: Record<string, Placed> = {}
  const art: EncounterArt = { images, particles: [], ink: null }
  if (effect < 39 || effect > 46) return art // 34 à 36 : la caméra seule
  const a = archive(rom)
  const cell = (pal: number, tiles: number, cells: number): Placed => cellImage(a[cells], a[tiles], palette(a[pal]))
  const screen = (map: number, tiles: number, pal: number): Img =>
    drawScreen(canvas(256, 192), readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[pal]), eightBits: false, bank: 0 })
  const solid = (w: number, h: number, colour: number[]): Placed => {
    const img = canvas(w, h)
    fill(img, 0, 0, w, h, colour)
    return centred(img)
  }
  if (effect === 39) images.small = cell(3, 156, 158)
  else if (effect <= 44) {
    const pal = findTables(rom).bosses[effect - 40]
    images.face = cell(pal, pal + 1, pal + 2)
    images.streaks = centred(screen(217, 216, 215))
    const back = screen(218, 216, 215)
    images.back = centred(back)
    for (const v of ROCKET_OPENINGS) images[`open${v}`] = centred(cut(back, 0, 96 - v, 256, 2 * v))
    images.band = centred(screen(221, 216, 215))
    const grey = Math.round((5 * 255) / 31) // fond uni du jeu : 5 sur 31 dans les trois couleurs
    images.gray = solid(256, 192, [grey, grey, grey, 255])
    const colours = palette(a[16])
    art.ink = [cssColor(colours, 1), cssColor(colours, 2)]
  } else if (effect === 45) {
    const door = cut(screen(168, 167, 166), 0, 0, 128, 192)
    const mirror = canvas(128, 192)
    for (let y = 0; y < 192; y++)
      for (let x = 0; x < 128; x++) mirror.rgba.set(door.rgba.subarray((y * 128 + 127 - x) * 4, (y * 128 + 128 - x) * 4), (y * 128 + x) * 4)
    images.doorLeft = centred(door)
    images.doorRight = centred(mirror)
  } else {
    images.red = cell(1, 10, 12)
    images.square = solid(32, 32, [0, 0, 0, 255])
  }
  return art
}

// Créatures en combat (ROM Platine seule) : les 2 images de face et de dos, les taches de l'espèce à
// taches, le remplaçant, l'ombre, la place à l'écran et le format attendu par les écrans de combat.
import type { BattleSprites } from '@shared/battle'
import { cropSquare, dsPng, opaqueBox } from '../dsSprites'
import type { NdsRom } from '../ndsRom'
import { creatureImage, creatureYOffset, findRomFile, type CreatureOptions } from './gen4Creatures'
import { colorize, crop, decryptChars, linearToIndexed, readNcgr, readPalette, type NdsImage } from './gen4Gfx'
import { monBattleData } from './gen4MonAnim'

const SIZE = 80
const SPOTTED = 327 // l'espèce dont les taches dépendent de chaque individu
const otherArchive = (rom: NdsRom): Buffer[] => rom.narc(findRomFile(rom, /\/pl_otherp[a-z]+\.narc$/))

export interface MonOptions extends Omit<CreatureOptions, 'frame' | 'back'> {
  /** Nombre propre à l'individu : place des taches. */
  personality?: number
}

type Spot = [x: number, y: number]

// Une liste de points (x, y) rangés ligne par ligne, finie par FF FF.
function readSpotList(code: Buffer, at: number): Spot[] | null {
  const spots: Spot[] = []
  for (let o = at; o + 1 < code.length; o += 2) {
    const x = code[o]
    const y = code[o + 1]
    if (x === 0xff && y === 0xff) return spots.length >= 12 ? spots : null
    const last = spots[spots.length - 1]
    if (x >= SIZE || y >= SIZE || (last && (y < last[1] || y > last[1] + 1 || (y === last[1] && x <= last[0])))) return null
    spots.push([x, y])
  }
  return null
}

// Les 4 taches, dans l'ordre : trouvées par la table de 4 adresses qui les désigne dans le code.
const spotMemo = new WeakMap<NdsRom, Spot[][] | null>()
export function monSpots(rom: NdsRom): Spot[][] | null {
  let found = spotMemo.get(rom)
  if (found !== undefined) return found
  const header = rom.read(0, 0x30)
  const code = rom.read(header.readUInt32LE(0x20), header.readUInt32LE(0x2c))
  const base = header.readUInt32LE(0x28) // adresse de chargement du code
  found = null
  for (let at = 0; at + 16 <= code.length && !found; at += 4) {
    const lists: Spot[][] = []
    for (let i = 0; i < 4; i++) {
      const offset = code.readUInt32LE(at + i * 4) - base
      const list = offset >= 0 && offset < code.length ? readSpotList(code, offset) : null
      if (!list) break
      lists.push(list)
    }
    if (lists.length === 4) found = lists
  }
  spotMemo.set(rom, found)
  return found
}

// Les taches changent les couleurs 1 à 3 du corps en 6 à 8. La 2e image est décalée de 14 pixels.
function drawSpots(px: Uint8Array, width: number, spots: Spot[][], personality: number): void {
  for (const frame of [0, 1]) {
    let p = personality >>> 0
    for (const list of spots) {
      const dx = (p & 15) - 8 + (frame ? SIZE - 14 : 0)
      const dy = ((p >>> 4) & 15) - 8
      for (const [x, y] of list) {
        const i = (y + dy) * width + x + dx
        if (px[i] >= 1 && px[i] <= 3) px[i] += 5
      }
      p >>>= 8
    }
  }
}

function sheetFrames(file: Buffer, palette: Buffer, edit?: (px: Uint8Array, width: number) => void): [NdsImage, NdsImage | null] {
  const px = linearToIndexed(decryptChars(readNcgr(file).data))
  const width = px.length / SIZE
  edit?.(px, width)
  const pal = readPalette(palette)
  const cut = (f: number): NdsImage | null => {
    const half = crop(px, width, f * SIZE, 0, SIZE, SIZE)
    return half.some((v) => v) ? colorize(half, SIZE, pal) : null
  }
  return [cut(0)!, cut(1)]
}

/** Les 2 images (80x80) de face ou de dos ; la 2e répète la 1re si l'espèce n'en a qu'une. */
export function monFrames(rom: NdsRom, num: number, back: boolean, o: MonOptions = {}): [NdsImage, NdsImage] | null {
  const first = creatureImage(rom, num, { ...o, back, frame: 0 })
  if (!first) return null
  const spots = num === SPOTTED && !back && o.personality !== undefined ? monSpots(rom) : null
  if (spots) {
    const arc = rom.narc(findRomFile(rom, /\/pl_[a-z]+gra\.narc$/))
    const slot = arc[num * 6 + (o.female ? 2 : 3)]?.length ? (o.female ? 2 : 3) : o.female ? 3 : 2
    const [a, b] = sheetFrames(arc[num * 6 + slot], arc[num * 6 + 4 + (o.shiny ? 1 : 0)], (px, w) => drawSpots(px, w, spots, o.personality!))
    return [a, b ?? a]
  }
  return [first, creatureImage(rom, num, { ...o, back, frame: 1 }) ?? first]
}

/** Le remplaçant (attaque qui crée un leurre). */
export function substituteImage(rom: NdsRom, back: boolean): NdsImage {
  const arc = otherArchive(rom)
  return sheetFrames(arc[arc.length - (back ? 5 : 4)], arc[arc.length - 3])[0]
}

/** Image de l'ombre (64x16) : 1 petite, 2 moyenne, 3 grande ; null = pas d'ombre. */
export function monShadowImage(rom: NdsRom, size: number): NdsImage | null {
  if (size < 1 || size > 3) return null
  const arc = otherArchive(rom)
  const px = linearToIndexed(decryptChars(readNcgr(arc[arc.length - 2]).data))
  return colorize(crop(px, px.length / SIZE, 0, (size - 1) * 16, 64, 16), 64, readPalette(arc[arc.length - 1]))
}

// Écran de la console : centre de chaque place de combat, [joueur, adversaire].
const PLACES = {
  single: [[[64, 112]], [[192, 50]]],
  double: [[[40, 112], [80, 120]], [[216, 50], [176, 42]]]
} as const
const SHADOW_DROP = 36 // l'ombre de l'adversaire est sous le centre de sa place

export interface MonPlace {
  /** Centre de l'image 80x80 sur l'écran 256x192. */
  x: number
  y: number
  /** Centre de l'ombre (adversaire seulement, comme sur la console). */
  shadow: { x: number; y: number; size: number } | null
}

export function monPlace(rom: NdsRom, num: number, back: boolean, o: MonOptions = {}, double = false, slot = 0): MonPlace | null {
  const data = monBattleData(rom, num)
  const drop = creatureYOffset(rom, num, { ...o, back })
  if (!data || drop === null) return null
  const [x, y] = PLACES[double ? 'double' : 'single'][back ? 0 : 1][double ? slot & 1 : 0]
  if (back) return { x, y: y + drop, shadow: null }
  return { x, y: y + drop - data.height, shadow: data.shadowSize ? { x: x + data.shadowX, y: y + SHADOW_DROP, size: data.shadowSize } : null }
}

// Format des écrans de combat actuels : mêmes repères que dsBattleSprites.
const GROUND = 31
const FOE_ROOM = 72
const MAX_DROP = 16
const RESTING = 3 // lévitation que les images posées au sol ont déjà d'office

function side(rom: NdsRom, num: number, back: boolean, o: MonOptions): { img: string; size: number; y: number } | null {
  const frames = monFrames(rom, num, back, o)
  const b = frames && opaqueBox(frames[0])
  if (!frames || !b) return null
  const im = frames[0]
  const q = cropSquare(b, SIZE)
  const out = new Uint8Array(q.size * q.size * 4)
  for (let y = 0; y < q.size; y++)
    for (let x = 0; x < q.size; x++) {
      const sx = x + q.x
      const sy = y + q.y
      if (sx >= 0 && sy >= 0 && sx < SIZE && sy < SIZE) out.set(im.rgba.subarray((sy * SIZE + sx) * 4, (sy * SIZE + sx) * 4 + 4), (y * q.size + x) * 4)
    }
  const lift = back ? 0 : Math.max(0, (monBattleData(rom, num)?.height ?? 0) - RESTING)
  const low = back ? 0 : Math.min(MAX_DROP, Math.max(0, b.y1 - b.y0 + 3 + lift - FOE_ROOM))
  return { img: dsPng({ width: q.size, height: q.size, rgba: out }), size: q.size, y: GROUND - b.y1 + q.y + q.size / 2 - lift + low }
}

const memos = new WeakMap<NdsRom, Map<string, BattleSprites>>()

export function gen4BattleSprites(rom: NdsRom, num: number, shiny: boolean, o: MonOptions = {}): BattleSprites {
  let memo = memos.get(rom)
  if (!memo) memos.set(rom, (memo = new Map()))
  const key = `${num}:${shiny}:${o.female ?? false}:${o.form ?? 0}:${num === SPOTTED ? (o.personality ?? '') : ''}`
  let s = memo.get(key)
  if (!s) {
    const f = side(rom, num, false, { ...o, shiny })
    const b = side(rom, num, true, { ...o, shiny })
    s = { front: f?.img ?? null, back: b?.img ?? null, frontY: f?.y, backY: b?.y, frontSize: f?.size, backSize: b?.size }
    if (memo.size > 60) memo.clear()
    memo.set(key, s)
  }
  return s
}

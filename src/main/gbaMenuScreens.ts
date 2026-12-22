import { decompressLz77 } from '@shared/lz77'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import type { MenuScreenInfo } from '@shared/menuScreens'

// Écrans Équipe et Sac de la ROM (ouverts en combat). Leurs images compressées sont rangées à la suite dans la
// ROM : on suit cette file en reconnaissant les tailles décompressées, sans adresse en dur.
type Rgb = [number, number, number]
type Pal = number[]

const align4 = (n: number): number => (n + 3) & ~3

function lzSizeAt(rom: Uint8Array, p: number): number {
  return rom[p] === 0x10 ? rom[p + 1] | (rom[p + 2] << 8) | (rom[p + 3] << 16) : -1
}

// Fin (alignée) d'un bloc compressé, sans le décompresser ; -1 si le bloc est invalide.
export function lzEnd(rom: Uint8Array, p: number): number {
  const size = lzSizeAt(rom, p)
  if (size <= 0 || size > 0x10000) return -1
  let src = p + 4
  let dst = 0
  while (dst < size) {
    if (src >= rom.length) return -1
    const flags = rom[src++]
    for (let bit = 7; bit >= 0 && dst < size; bit--) {
      if ((flags >> bit) & 1) {
        if ((((rom[src] & 15) << 8) | rom[src + 1]) + 1 > dst) return -1
        dst += (rom[src] >> 4) + 3
        src += 2
      } else {
        src++
        dst++
      }
    }
  }
  return align4(src)
}

// Suite de blocs compressés à partir de p : leurs positions, si les tailles sont celles attendues (0 = n'importe).
function chain(rom: Uint8Array, p: number, sizes: number[]): number[] | null {
  const out: number[] = []
  for (const s of sizes) {
    const n = lzSizeAt(rom, p)
    if (n <= 0 || (s && n !== s)) return null
    const end = lzEnd(rom, p)
    if (end < 0) return null
    out.push(p)
    p = end
  }
  return out
}

// Bloc compressé qui se termine juste avant p.
function blockBefore(rom: Uint8Array, p: number): number {
  for (let q = p - 8; q > p - 0x4000 && q >= 0; q -= 4) if (rom[q] === 0x10 && lzEnd(rom, q) === p) return q
  return -1
}

function palette(b: Uint8Array): Pal {
  const out: Pal = []
  for (let i = 0; i + 1 < b.length; i += 2) out.push((b[i] | (b[i + 1] << 8)) & 0x7fff)
  return out
}
const rgb = (c: number): Rgb => [c & 31, (c >> 5) & 31, (c >> 10) & 31].map((v) => Math.round((v * 255) / 31)) as Rgb
const hex = (c: number): string => '#' + rgb(c).map((v) => v.toString(16).padStart(2, '0')).join('')

class Canvas {
  readonly data: Buffer
  constructor(readonly w: number, readonly h: number) {
    this.data = Buffer.alloc(w * h * 4)
  }
  // tuile de 8x8 en 4 bits ; la couleur 0 reste transparente
  tile(tiles: Uint8Array, id: number, dx: number, dy: number, color: (i: number) => number, flip = 0): void {
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const sx = flip & 1 ? 7 - x : x
        const sy = flip & 2 ? 7 - y : y
        const b = tiles[id * 32 + sy * 4 + (sx >> 1)] ?? 0
        const i = sx & 1 ? b >> 4 : b & 15
        if (i) this.data.set([...rgb(color(i) ?? 0), 255], ((dy + y) * this.w + dx + x) * 4)
      }
  }
  // carte de tuiles (entrées de 16 bits) ; bank force la palette
  map(tiles: Uint8Array, map: Uint8Array, mapW: number, tw: number, th: number, dx: number, dy: number, pal: Pal, bank?: number): void {
    for (let ty = 0; ty < th; ty++)
      for (let tx = 0; tx < tw; tx++) {
        const i = (ty * mapW + tx) * 2
        const e = map[i] | (map[i + 1] << 8)
        const k = bank ?? e >> 12
        this.tile(tiles, e & 0x3ff, dx + tx * 8, dy + ty * 8, (c) => pal[k * 16 + c], (e >> 10) & 3)
      }
  }
  fill(c: number): void {
    for (let i = 0; i < this.w * this.h; i++) this.data.set([...rgb(c), 255], i * 4)
  }
  png(): Buffer {
    return encodePngRgba(this.w, this.h, this.data)
  }
}

function sprites(tiles: Uint8Array, pal: Pal, tw: number, th: number): Buffer {
  const c = new Canvas(tw * 8, th * 8)
  for (let i = 0; i < tw * th; i++) c.tile(tiles, i, (i % tw) * 8, Math.floor(i / tw) * 8, (k) => pal[k])
  return c.png()
}

// Plans des cases de l'équipe : un octet par tuile, non compressés, reconnus à leur forme
// (bords différents, intérieur répété).
const same = (rom: Uint8Array, p: number, n: number): boolean => {
  for (let i = 1; i < n; i++) if (rom[p + i] !== rom[p]) return false
  return true
}
// Petites icônes « objet tenu » (8x8, objet puis lettre) : fiche {image, 0x40 octets, étiquette} et fiche {palette, même étiquette}.
const HOLD_TAG = 0xd750
function extractHold(r: Reader): MenuFile | null {
  let img = -1
  let pal = -1
  for (let p = 0; p + 8 <= r.rom.length && (img < 0 || pal < 0); p += 4) {
    if (!r.isPtr(r.u32(p))) continue
    if (r.u16(p + 4) === 0x40 && r.u16(p + 6) === HOLD_TAG) img = r.off(r.u32(p))
    else if (r.u32(p + 4) === HOLD_TAG) pal = r.off(r.u32(p))
  }
  return img < 0 || pal < 0 ? null : { name: 'party-hold.png', data: sprites(r.rom.subarray(img, img + 0x40), palette(r.rom.subarray(pal, pal + 32)), 1, 2) }
}

interface SlotMaps { main: number; wide: number; empty: number }
export function findSlotMaps(rom: Uint8Array, tileCount: number): SlotMaps | null {
  const framed = (p: number, w: number): boolean => rom[p] !== rom[p + 1] && rom[p + w - 1] !== rom[p + 1] && rom[p] !== rom[p + w - 1] && same(rom, p + 1, w - 2)
  const inRange = (p: number, n: number): boolean => {
    for (let i = 0; i < n; i++) if (rom[p + i] >= tileCount) return false
    return true
  }
  const wideAt = (p: number): boolean => framed(p, 18) && framed(p + 36, 18) && rom[p + 1] !== rom[p + 37] && rom[p + 18] !== rom[p + 19] && rom[p + 35] !== rom[p + 34] && inRange(p, 54)
  for (let p = 0; p + 320 < rom.length; p++) {
    if (rom[p] >= tileCount || rom[p + 1] === 0 || rom[p + 1] !== rom[p + 2] || !framed(p, 10)) continue
    // grande case : trois lignes identiques au milieu, une ligne de barre de PV, deux lignes de bas
    if (!framed(p + 10, 10) || !framed(p + 50, 10) || !framed(p + 60, 10) || !inRange(p, 70)) continue
    let ok = same(rom, p + 43, 2) || rom[p + 41] !== rom[p + 42]
    for (let i = 0; i < 10 && ok; i++) ok = rom[p + 10 + i] === rom[p + 20 + i] && rom[p + 10 + i] === rom[p + 30 + i]
    if (!ok || framed(p + 40, 10)) continue
    const wides: number[] = []
    for (let q = p + 70; q < p + 270; q++) if (wideAt(q)) wides.push(q)
    const wide = wides.find((q) => !same(rom, q + 19, 16))
    const empty = wides.find((q) => rom[q + 19] === 0 && same(rom, q + 19, 16))
    if (wide !== undefined && empty !== undefined) return { main: p, wide, empty }
  }
  return null
}

// Bouton RETOUR (7x2 tuiles) : milieu répété, bas = haut retourné.
function findCancel(r: Reader): number {
  for (let p = 0; p + 28 <= r.rom.length; p += 2) {
    const m = r.u16(p + 2)
    if ((m & 0x3ff) === 0 || (m & 0x3ff) > 0x40 || (m & 0xc00) !== 0) continue
    let ok = true
    for (let i = 2; i < 6 && ok; i++) ok = r.u16(p + i * 2) === m
    for (let i = 8; i < 13 && ok; i++) ok = r.u16(p + i * 2) === (m | 0x800)
    if (!ok) continue
    const c = [0, 6, 7, 13].map((i) => r.u16(p + i * 2) & 0x3ff)
    if (c[0] < 0x40 && new Set([...c, m & 0x3ff]).size === 5) return p
  }
  return -1
}

export interface MenuFile { name: string; data: Buffer }

// Couleurs remplacées dans la palette d'une case selon son état (numéros de couleur de l'écran).
const OFFSETS = [4, 5, 6, 1, 7, 8]
const STATES = {
  normal: [52, 53, 54, 49, 55, 56],
  selected: [116, 117, 118, 97, 103, 104],
  fainted: [84, 85, 86, 81, 87, 88],
  faintedSelected: [148, 149, 150, 97, 103, 104]
}

function extractParty(r: Reader): { files: MenuFile[]; info: MenuScreenInfo['party'] } | null {
  const rom = r.rom
  for (let p = 0; p + 8 < rom.length; p += 4) {
    if (lzSizeAt(rom, p) !== 0x160) continue
    // palette, plan du fond, Ball ouverte/fermée, petite Ball, palette, icônes de statut, palette
    const c = chain(rom, p, [0x160, 0x800, 0x400, 0, 0x20, 0x400, 0x20])
    const g = c && blockBefore(rom, p)
    if (!c || !g || g < 0) continue
    const lz = (o: number): Uint8Array => decompressLz77(rom, o)
    const tiles = lz(g)
    const pal = palette(lz(c[0]))
    const slots = findSlotMaps(rom, tiles.length / 32)
    if (!slots) return null
    const map = lz(c[1])
    const bg = new Canvas(256, 160)
    bg.fill(pal[0])
    bg.map(tiles, map, 32, 32, 20, 0, 0, pal)
    const files: MenuFile[] = [{ name: 'party-bg.png', data: bg.png() }]
    const cancel = findCancel(r)
    if (cancel >= 0) {
      const b = new Canvas(56, 32)
      for (const k of [0, 1]) b.map(tiles, rom.subarray(cancel, cancel + 28), 7, 7, 2, 0, k * 16, pal, k + 1)
      files.push({ name: 'party-cancel.png', data: b.png() })
    }
    const states = Object.values(STATES)
    const main = new Canvas(80, 56 * states.length)
    const wide = new Canvas(144, 24 * (states.length + 1))
    const slot = (cv: Canvas, at: number, w: number, h: number, dy: number, ids: number[]): void => {
      const sub = pal.slice(48, 64)
      OFFSETS.forEach((o, i) => (sub[o] = pal[ids[i]]))
      for (let i = 0; i < w * h; i++) cv.tile(tiles, rom[at + i], (i % w) * 8, dy + Math.floor(i / w) * 8, (k) => sub[k])
    }
    states.forEach((ids, i) => {
      slot(main, slots.main, 10, 7, i * 56, ids)
      slot(wide, slots.wide, 18, 3, i * 24, ids)
    })
    slot(wide, slots.empty, 18, 3, states.length * 24, STATES.normal)
    files.push({ name: 'party-main.png', data: main.png() }, { name: 'party-wide.png', data: wide.png() })
    files.push({ name: 'party-ball.png', data: sprites(lz(c[2]), palette(lz(c[4])), 4, 8) })
    files.push({ name: 'party-status.png', data: sprites(lz(c[5]), palette(lz(c[6])), 4, 8) })
    const h = (i: number): string => hex(pal[i])
    return {
      files,
      info: {
        ink: h(51),
        shade: h(50),
        male: [h(59), h(60)],
        female: [h(75), h(76)],
        hp: { green: [h(58), h(57)], yellow: [h(74), h(73)], red: [h(90), h(89)], empty: [h(61), h(50)] }
      }
    }
  }
  return null
}

function extractBag(r: Reader): { files: MenuFile[]; info: MenuScreenInfo['bag'] } | null {
  const rom = r.rom
  const lz = (o: number): Uint8Array => decompressLz77(rom, o)
  const make = (tiles: number, map: number, pals: [Pal, Pal], bags: [number, number], bagPal: number, kind: 'kanto' | 'hoenn'): { files: MenuFile[]; info: MenuScreenInfo['bag'] } => {
    const files: MenuFile[] = []
    ;(['m', 'f'] as const).forEach((s, i) => {
      const cv = new Canvas(256, 160)
      cv.fill(pals[i][0])
      cv.map(lz(tiles), lz(map), 32, 32, 20, 0, 0, pals[i])
      const t = lz(bags[i])
      files.push({ name: `bag-bg-${s}.png`, data: cv.png() }, { name: `bag-${s}.png`, data: sprites(t, palette(lz(bagPal)), 8, t.length / 256) })
    })
    // Hoenn : les textes prennent leurs couleurs dans la palette du fond ; carré de la poche ouverte = tuile 0x2b
    if (kind === 'kanto') return { files, info: { kind } }
    ;(['m', 'f'] as const).forEach((s, i) => {
      const dot = new Canvas(8, 8)
      dot.tile(lz(tiles), 0x2b, 0, 0, (k) => pals[i][16 + k])
      files.push({ name: `bag-dot-${s}.png`, data: dot.png() })
    })
    const h = (i: number): string => hex(pals[0][16 + i])
    return { files, info: { kind, text: [h(1), h(3)], title: [h(1), h(4)] } }
  }
  for (let p = 0; p + 8 < rom.length; p += 4) {
    const n = lzSizeAt(rom, p)
    if (n === 0x2000) {
      // Kanto : ... tuiles, plan, plan du PC, palette garçon (3 lignes), palette fille (1 ligne), sac garçon, sac fille, palette
      const c = chain(rom, p, [0x2000, 0x2000, 0x20])
      if (!c) continue
      const back: number[] = []
      for (let q = p, i = 0; i < 5; i++) {
        q = blockBefore(rom, q)
        if (q < 0) break
        back.push(q)
      }
      const [pf, pm, mapPc, map, tiles] = back
      if (back.length < 5 || lzSizeAt(rom, pf) !== 0x20 || lzSizeAt(rom, pm) !== 0x60 || lzSizeAt(rom, mapPc) !== 0x800 || lzSizeAt(rom, map) !== 0x800) continue
      const m = palette(lz(pm))
      return make(tiles, map, [m, [...palette(lz(pf)), ...m.slice(16)]], [c[0], c[1]], c[2], 'kanto')
    }
    if (n === 0x3000) {
      // Hoenn : sac garçon, sac fille, palette, palettes garçon et fille (2 lignes), tuiles, plan
      const c = chain(rom, p, [0x3000, 0x3000, 0x20, 0x40, 0x40, 0, 0x800])
      if (c) return make(c[5], c[6], [palette(lz(c[3])), palette(lz(c[4]))], [c[0], c[1]], c[2], 'hoenn')
    }
  }
  return null
}

// Flèches rouges de défilement : palette brute suivie de trois blocs compressés (flèche couchée, cadre, flèche debout).
function extractArrows(r: Reader): MenuFile | null {
  const rom = r.rom
  for (let p = 32; p + 8 < rom.length; p += 4) {
    if (lzSizeAt(rom, p) !== 0x100) continue
    const c = chain(rom, p, [0x100, 0x100, 0x80])
    if (!c) continue
    const pal = palette(rom.subarray(p - 32, p))
    // 16x48 : couchée (2 images), puis debout
    return { name: 'menu-arrows.png', data: sprites(Buffer.concat([decompressLz77(rom, p), decompressLz77(rom, c[2])]), pal, 2, 6) }
  }
  return null
}

export function extractMenuScreens(r: Reader): { files: MenuFile[]; info: MenuScreenInfo } | null {
  const party = extractParty(r)
  const bag = extractBag(r)
  if (!party || !bag) return null
  const extra = [extractArrows(r), extractHold(r)].filter((f): f is MenuFile => f !== null)
  return { files: [...party.files, ...bag.files, ...extra], info: { party: party.info, bag: bag.info } }
}

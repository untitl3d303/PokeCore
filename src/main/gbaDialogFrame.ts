import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'

// Cadre de la boîte de dialogue sur la carte (bandeau du bas, 240x48 à la console).
// Le jeu le dessine avec 14 tuiles (0x280 octets chargés) et la 1re des 5 palettes standard des fenêtres.
// Repérage par structure :
//  - la table des 10 cadres au choix du joueur = 10 paires (tuiles, palette), palettes espacées de 0x20 ;
//    les 5 palettes standard (5 x 0x20) sont juste avant cette table ;
//  - le code qui charge les cadres de fenêtre lit, dans l'ordre : aide, dialogue, panneau, standard, journal, table.
//    Le panneau = tuiles du 1er cadre au choix - 0x260 ; les tuiles du dialogue sont chargées juste avant lui.
// Sortie : 40x48 = colonnes gauche (2 tuiles), milieu (1 tuile, à étirer), droite (2 tuiles), 6 rangées.
export const FRAME_W = 40
export const FRAME_H = 48

function findUserFrames(r: Reader): number {
  const isPtr = (v: number): boolean => v >= 0x8000000 && v < 0x8000000 + r.rom.length
  for (let p = 0; p + 80 <= r.rom.length; p += 4) {
    let ok = true
    for (let i = 0; i < 10 && ok; i++) {
      const g = r.u32(p + i * 8)
      const q = r.u32(p + i * 8 + 4)
      if (!isPtr(g) || !isPtr(q)) ok = false
      else if (i > 0 && (q - r.u32(p + i * 8 - 4) !== 0x20 || g <= r.u32(p + i * 8 - 8))) ok = false
    }
    if (ok) return p
  }
  return -1
}

// Pointeurs lus par « ldr rX, [pc, #n] » dans le code, dans l'ordre.
function ldrTargets(r: Reader, from: number, to: number): { at: number; v: number }[] {
  const out: { at: number; v: number }[] = []
  for (let k = Math.max(0, from); k + 2 <= to; k += 2) {
    const ins = r.rom.readUInt16LE(k)
    if ((ins & 0xf800) !== 0x4800) continue
    const lit = ((k + 4) & ~3) + (ins & 0xff) * 4
    if (lit + 4 <= r.rom.length) out.push({ at: k, v: r.u32(lit) })
  }
  return out
}

function findDialogTiles(r: Reader, users: number): number {
  const signpost = r.u32(users) - 0x260
  const table = 0x8000000 + users
  for (let k = 0; k + 2 <= r.rom.length; k += 2) {
    const ins = r.rom.readUInt16LE(k)
    if ((ins & 0xf800) !== 0x4800) continue
    const lit = ((k + 4) & ~3) + (ins & 0xff) * 4
    if (lit + 4 > r.rom.length || r.u32(lit) !== table) continue
    const before = ldrTargets(r, k - 0x140, k)
    const i = before.findIndex((x) => x.v === signpost)
    if (i > 0) return r.off(before[i - 1].v)
  }
  return -1
}

// Émeraude : LoadMessageBoxGfx charge 0x1C0 octets de tuiles (« movs r2, #0xE0 ; lsls r2, r2, #1 ») dont le pointeur
// vient d'un « ldr r1 » juste avant ; la palette du cadre (0x20 octets) précède les tuiles dans la ROM.
function findEmeraldBox(r: Reader): number {
  const pat = Buffer.from([0xe0, 0x22, 0x52, 0x00])
  for (let i = r.rom.indexOf(pat); i >= 0; i = r.rom.indexOf(pat, i + 1)) {
    if (i & 1) continue
    const ld = ldrTargets(r, i - 16, i).filter((x) => (r.rom.readUInt16LE(x.at) >> 8 & 7) === 1 && r.isPtr(x.v))
    const g = ld.length ? r.off(ld[ld.length - 1].v) : -1
    if (g >= 0x20 && g + 0x1c0 <= r.rom.length && [...Array(16)].every((_, k) => r.rom.readUInt16LE(g - 0x20 + k * 2) < 0x8000)) return g
  }
  return -1
}

// Rangées du cadre (tuile, retournée verticalement) ; -1 = intérieur (couleur 1). Colonnes : g, g2, milieu, d, d2.
const row = (a: number[], flip: boolean): [number, boolean][] => a.map((t) => [t, flip])
const FR_ROWS: [number, boolean][][] = [
  row([0, 1, 2, 3, 4], false),
  row([5, 6, -1, 8, 9], false),
  row([10, 11, -1, 12, 13], false),
  row([10, 11, -1, 12, 13], true),
  row([5, 6, -1, 8, 9], true),
  row([0, 1, 2, 3, 4], true)
]
// Émeraude (WindowFunc_DrawDialogueFrame) : haut = 1, 3, 4 (étiré), 5, 6 ; côtés = 7, 9 | 10 ; bas = haut retourné.
const EM_ROWS: [number, boolean][][] = [
  row([1, 3, 4, 5, 6], false),
  ...[0, 1, 2, 3].map(() => row([7, 9, -1, -1, 10], false)),
  row([1, 3, 4, 5, 6], true)
]

// Entrée `i` de la table : mêmes signes que les 10 premières (palettes à la suite, tuiles plus loin dans la ROM).
function follows(r: Reader, table: number, i: number): boolean {
  const at = table + i * 8
  if (at + 8 > r.rom.length) return false
  const g = r.u32(at)
  const q = r.u32(at + 4)
  return r.isPtr(g) && r.isPtr(q) && q - r.u32(at - 4) === 0x20 && g > r.u32(at - 8)
}

/** Nombre de cadres au choix du joueur dans cette ROM (0 : table introuvable). */
export function countUserFrames(r: Reader): number {
  const table = findUserFrames(r)
  if (table < 0) return 0
  let n = 10
  while (follows(r, table, n)) n++
  return n
}

/** Tous les cadres au choix, dans l'ordre du menu du jeu. */
export function extractMenuFrames(r: Reader): Buffer[] {
  const table = findUserFrames(r)
  const count = countUserFrames(r)
  return [...Array(count)].map((_, n) => menuFrameAt(r, table, n)).filter((png): png is Buffer => png !== null)
}

// Cadre des menus (OUI/NON, choix) : un des cadres au choix du joueur (le 1er = réglage par défaut), 9 tuiles de 8x8
// (0x120 octets) posées en 3x3 comme WindowFunc_DrawStdFrameWithCustomTileAndPalette : coins, bords, milieu.
// Sortie 24x24, à étirer en « 9 morceaux ». Rouge Feu, Vert Feuille et Émeraude ont la même table (paires tuiles, palette).
export function extractMenuFrame(r: Reader): Buffer | null {
  const users = findUserFrames(r)
  return users < 0 ? null : menuFrameAt(r, users, 0)
}

function menuFrameAt(r: Reader, table: number, n: number): Buffer | null {
  const tiles = r.off(r.u32(table + n * 8))
  const palAt = r.off(r.u32(table + n * 8 + 4))
  if (tiles < 0 || palAt < 0 || tiles + 0x120 > r.rom.length) return null
  const pal = [...Array(16)].map((_, i) => r.rom.readUInt16LE(palAt + i * 2))
  const rgba = Buffer.alloc(24 * 24 * 4)
  for (let t = 0; t < 9; t++) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const b = r.rom[tiles + t * 32 + y * 4 + (x >> 1)]
        // La tuile du milieu n'est jamais posée par le jeu : c'est la fenêtre, remplie de blanc (palette des textes).
        const ci = x & 1 ? b >> 4 : b & 15
        if (ci === 0 && t !== 4) continue
        const c = t === 4 ? 0x7fff : pal[ci]
        const o = (((t / 3) | 0) * 8 + y) * 24 * 4 + ((t % 3) * 8 + x) * 4
        rgba[o] = Math.round(((c & 31) * 255) / 31)
        rgba[o + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
        rgba[o + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
        rgba[o + 3] = 255
      }
    }
  }
  return encodePngRgba(24, 24, rgba)
}

// Flèche « la suite » d'Émeraude : bande de 8x48 (4 bits), affichée en 8x16 en la faisant glisser de 0, 1, 2 puis 1
// ligne. Repérage : ce petit tableau de décalages (suivi des vitesses de défilement 1, 2, 4) vient juste après les
// quatre images de flèches (192 + 192 + 256 + 1024 octets), dont la flèche est la première. Couleurs : cadre du dialogue.
const ARROW_STEPS = Buffer.from([0, 1, 2, 1, 1, 2, 4])
const ARROWS_SIZE = 192 + 192 + 256 + 1024

export function extractDialogArrow(r: Reader): Buffer | null {
  const box = findEmeraldBox(r)
  if (box < 0) return null
  for (let i = r.rom.indexOf(ARROW_STEPS); i >= 0; i = r.rom.indexOf(ARROW_STEPS, i + 1)) {
    const at = i - ARROWS_SIZE
    if (at < 0) continue
    const art = r.rom.subarray(at, at + 192)
    // trois couleurs seulement (vide, contour, rouge) et une image non vide
    if (!art.every((b) => [0, 2, 4].includes(b & 15) && [0, 2, 4].includes(b >> 4)) || !art.subarray(0, 64).some((b) => b)) continue
    const rgba = Buffer.alloc(8 * 16 * 4)
    for (let p = 0; p < 8 * 16; p++) {
      const b = art[p >> 1]
      const ci = p & 1 ? b >> 4 : b & 15
      if (!ci) continue
      const c = r.rom.readUInt16LE(box - 0x20 + ci * 2)
      rgba[p * 4] = Math.round(((c & 31) * 255) / 31)
      rgba[p * 4 + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
      rgba[p * 4 + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
      rgba[p * 4 + 3] = 255
    }
    return encodePngRgba(8, 16, rgba)
  }
  return null
}

export function extractDialogFrame(r: Reader): Buffer | null {
  let tiles = -1
  let palAt = -1
  let rows = FR_ROWS
  const users = findUserFrames(r)
  if (users >= 0) {
    tiles = findDialogTiles(r, users)
    palAt = users - 5 * 0x20
  }
  if (tiles < 0) {
    tiles = findEmeraldBox(r)
    palAt = tiles - 0x20
    rows = EM_ROWS
  }
  if (tiles < 0 || tiles + 0x280 > r.rom.length) return null
  const pal = [...Array(16)].map((_, i) => r.rom.readUInt16LE(palAt + i * 2))
  const rgba = Buffer.alloc(FRAME_W * FRAME_H * 4)
  rows.forEach((cells, ty) =>
    cells.forEach(([t, flip], tx) => {
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const sy = flip ? 7 - y : y
          const b = t < 0 ? 0x11 : r.rom[tiles + t * 32 + sy * 4 + (x >> 1)]
          const ci = x & 1 ? b >> 4 : b & 15
          const o = ((ty * 8 + y) * FRAME_W + tx * 8 + x) * 4
          if (ci === 0) continue // transparent
          const c = pal[ci]
          rgba[o] = Math.round(((c & 31) * 255) / 31)
          rgba[o + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
          rgba[o + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
          rgba[o + 3] = 255
        }
      }
    })
  )
  return encodePngRgba(FRAME_W, FRAME_H, rgba)
}

// Icônes de menu des monstres DS (archive a/0/0/7) : 2 images 32x32 superposées par monstre.
// Fichiers : 0 = palettes (3 banques de 16 couleurs), 1 = palettes de boîte, 2..7 = cellules, puis 2 fichiers par
// numéro (mâle, femelle) à partir du 8e. La banque de couleurs de chaque monstre est dans une table du programme (arm9),
// compressé en BLZ : on le décompresse et on cherche la table par sa structure.
import type { NdsRom } from './ndsRom'
import { readMonImage, readPalette, tilesToIndexed, type NdsImage } from './ndsSprites'
import { unpacked } from './ndsRom'

const FIRST_ICON = 8

// Décompression BLZ (LZ « à l'envers » du programme ARM9). Retourne le tampon d'origine s'il n'est pas compressé.
export function blzDecompress(buf: Buffer): Buffer {
  const len = buf.length
  if (len < 8) return buf
  const hdrLen = buf[len - 5]
  const encLen = buf.readUInt32LE(len - 8) & 0xffffff
  const inc = buf.readUInt32LE(len - 4)
  if (inc === 0 || hdrLen < 8 || hdrLen > 0x20 || encLen > len) return buf
  const out = Buffer.alloc(len + inc)
  buf.copy(out, 0)
  let src = len - hdrLen
  let dst = len + inc
  const stop = len - encLen
  while (dst > stop && src > stop) {
    const flags = buf[--src]
    for (let mask = 0x80; mask > 0; mask >>= 1) {
      if (flags & mask) {
        const hi = buf[--src]
        const lo = buf[--src]
        const n = (hi >> 4) + 3
        const pos = (((hi & 15) << 8) | lo) + 3
        for (let k = 0; k < n; k++) {
          dst--
          out[dst] = out[dst + pos]
        }
      } else out[--dst] = buf[--src]
      if (dst <= stop) break
    }
  }
  return out
}

// Programme ARM9 décompressé (adresse et taille lues dans l'en-tête de la ROM).
export function readArm9(rom: NdsRom): Buffer {
  const h = rom.read(0, 0x40)
  return blzDecompress(rom.read(h.readUInt32LE(0x20), h.readUInt32LE(0x2c)))
}

// Table des banques de couleurs : un octet par numéro (bas = mâle, haut = femelle), chaque quartet entre 0 et 2.
// On prend la plus longue suite d'au moins 683 octets de ce genre qui n'est pas presque vide.
const tables = new WeakMap<NdsRom, Buffer>()
function bankTable(rom: NdsRom): Buffer {
  const known = tables.get(rom)
  if (known) return known
  const a = readArm9(rom)
  let best: Buffer | null = null
  let start = -1
  let nonZero = 0
  for (let i = 0; i <= a.length; i++) {
    const ok = i < a.length && (a[i] & 15) <= 2 && a[i] >> 4 <= 2
    if (ok) {
      if (start < 0) {
        start = i
        nonZero = 0
      }
      if (a[i]) nonZero++
    } else if (start >= 0) {
      if (i - start >= 683 && nonZero > (i - start) / 4 && (!best || i - start > best.length)) best = a.subarray(start, i)
      start = -1
    }
  }
  if (!best) throw new Error('table des palettes d icônes introuvable')
  const table = best.subarray(calibrate(rom, best))
  tables.set(rom, table)
  return table
}

// Couleur moyenne des pixels opaques.
function mean(rgba: Uint8Array): number[] {
  const m = [0, 0, 0]
  let n = 0
  for (let i = 0; i < rgba.length; i += 4)
    if (rgba[i + 3]) {
      m[0] += rgba[i]
      m[1] += rgba[i + 1]
      m[2] += rgba[i + 2]
      n++
    }
  return m.map((v) => v / Math.max(1, n))
}

// Quelques octets voisins de la table ont aussi des quartets <= 2 : on cherche le décalage (0..8) pour lequel
// la banque lue colle le mieux à la couleur de l'image de face du monstre (échantillon d'un monstre sur 4).
function calibrate(rom: NdsRom, run: Buffer): number {
  const arc = rom.narc('a/0/0/7')
  const pal = readPalette(arc[0])
  const nBanks = pal.length / 64
  const wanted: number[] = [0]
  for (let n = 1; n <= 649; n += 4) {
    const px = tilesToIndexed(iconChars(arc, n, false), 32, 64)
    const face = mean(readMonImage(rom, n).rgba)
    let bestBank = 0
    let bestDist = Infinity
    for (let bk = 0; bk < nBanks; bk++) {
      const rg = new Uint8Array(px.length * 4)
      for (let i = 0; i < px.length; i++) if (px[i]) rg.set(pal.subarray((bk * 16 + px[i]) * 4, (bk * 16 + px[i]) * 4 + 4), i * 4)
      const m = mean(rg)
      const d = Math.hypot(m[0] - face[0], m[1] - face[1], m[2] - face[2])
      if (d < bestDist) {
        bestDist = d
        bestBank = bk
      }
    }
    wanted.push(n, bestBank)
  }
  let bestShift = 0
  let bestScore = -1
  for (let shift = 0; shift <= 8; shift++) {
    let score = 0
    for (let k = 1; k < wanted.length; k += 2) if ((run[wanted[k] + shift] & 15) === wanted[k + 1]) score++
    if (score > bestScore) {
      bestScore = score
      bestShift = shift
    }
  }
  return bestShift
}

// Tuiles 4 bits du fichier d'icône (mâle ou femelle), 1024 octets.
function iconChars(arc: Buffer[], num: number, female: boolean): Buffer { // num = groupe d'images
  const raw = unpacked(arc[FIRST_ICON + num * 2 + (female ? 1 : 0)])
  if (raw.toString('latin1', 0, 4) !== 'RGCN') throw new Error('icône invalide')
  const size = raw.readUInt32LE(40)
  if (size !== (32 * 64) / 2) throw new Error(`icône de taille inattendue (${size} octets)`)
  return raw.subarray(48, 48 + size)
}

// Icône 32x64 : deux images 32x32 superposées (l'animation de menu alterne les deux).
export function readMonIcon(rom: NdsRom, num: number, female = false, group = num): NdsImage {
  if (!Number.isInteger(num) || num < 1 || num > 649) throw new RangeError(`numéro de monstre hors plage : ${num}`)
  const arc = rom.narc('a/0/0/7')
  const useFemale = female && !!arc[FIRST_ICON + group * 2 + 1]?.length
  const px = tilesToIndexed(iconChars(arc, group, useFemale), 32, 64)
  const pal = readPalette(arc[0])
  // la table des banques range les formes deux places plus loin que leurs images (après les deux oeufs)
  const entry = bankTable(rom)[group === num ? num : group + 2]
  const bank = (useFemale ? entry >> 4 : entry & 15) % Math.max(1, pal.length / 64)
  const rgba = new Uint8Array(px.length * 4)
  for (let i = 0; i < px.length; i++) {
    const p = (bank * 16 + px[i]) * 4
    rgba.set(pal.subarray(p, p + 4), i * 4)
  }
  return { width: 32, height: 64, rgba }
}

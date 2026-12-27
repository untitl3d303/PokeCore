// Images des dresseurs d'Unys : face (a/0/7/1) et dos (a/0/7/2), huit fichiers par image : image seule 80×80 (vide pour
// beaucoup), feuille de pièces, cellules, mouvements, poses, animations de poses, quads, palette. Même montage que les
// monstres : la marionnette est lue par readPuppet, à qui l'on présente les cinq fichiers aux places qu'il attend.
import { puppetQuads, type Puppet } from '../../../shared/mcss'
import { readPuppet } from '../mcssParse'
import { unpacked, type NdsRom } from '../ndsRom'
import { readPalette, type NdsImage } from '../ndsSprites'
import { GEN5_PIC_FILES, GEN5_TRAINER_PICS } from './gen5Trainers'

export const GEN5_TRAINER_BACKS = 'a/0/7/2'
export const PIC_SIZE = 80
const SHEET_WIDTH = 256
// image seule : morceaux rangés l'un après l'autre (x, y, largeur, hauteur)
const BLOCKS_80 = [[0, 0, 64, 64], [64, 0, 16, 64], [0, 64, 32, 16], [32, 64, 32, 16], [64, 64, 16, 16]]

const pixels = (blob: Buffer): Buffer => {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RGCN') throw new Error('image de dresseur invalide')
  return raw.subarray(48, 48 + raw.readUInt32LE(40))
}

function still(chars: Buffer, pal: Uint8Array): NdsImage | null {
  if (chars.length !== (PIC_SIZE * PIC_SIZE) / 2 || chars.every((v) => v === 0)) return null
  const rgba = new Uint8Array(PIC_SIZE * PIC_SIZE * 4)
  let at = 0
  for (const [bx, by, bw, bh] of BLOCKS_80)
    for (let ty = by; ty < by + bh; ty += 8)
      for (let tx = bx; tx < bx + bw; tx += 8)
        for (let k = 0; k < 64; k++, at++) {
          const v = (chars[at >> 1] >> ((at & 1) * 4)) & 15
          if (v) rgba.set(pal.subarray(v * 4, v * 4 + 4), ((ty + (k >> 3)) * PIC_SIZE + tx + (k & 7)) * 4)
        }
  return { width: PIC_SIZE, height: PIC_SIZE, rgba }
}

// Images de l'animation de lancer d'une vue de dos : repos, le bras qui s'arme, puis le geste (60 par seconde).
const THROW = [0, 24, 33, 37, 50]

/** Marionnette d'une image (null : fichiers absents ou illisibles) ; `second` : sa seconde animation (le lancer). */
export function gen5TrainerPuppet(rom: NdsRom, archive: string, pic: number, second = false): Puppet | null {
  const files = rom.narc(archive)
  const own = [2, 3, 4, 5, 6].map((k) => files[pic * GEN5_PIC_FILES + k])
  if (own.some((f) => !f || f.length < 32)) return null
  if (second) {
    // readPuppet ne garde la seconde animation que si le fichier de quads annonce une pause : on l'annonce sur une copie
    const tail = 12 + 48 * own[4].readUInt32LE(0)
    const info = Buffer.alloc(Math.max(own[4].length, tail + 2))
    own[4].copy(info)
    info[tail] = 0
    own[4] = info
  }
  const puppet = readPuppet({ narc: () => [undefined, undefined, undefined, undefined, ...own] } as unknown as NdsRom, 0)
  if (!second) return puppet
  return puppet?.rest?.pose ? { ...puppet, multi: puppet.rest.pose, rest: undefined, restart: true } : null
}

type Dot = [x: number, y: number, color: number]

// Pixels de la pose au temps `t`, dans le repère de la marionnette.
function dotsAt(sheet: Buffer, puppet: Puppet, t: number): Dot[] {
  const dots: Dot[] = []
  for (const q of puppetQuads(puppet, t)) {
    const [a, b, c, d, e, f] = q.m
    const det = a * d - b * c
    if (!det) continue
    const xs = [e, a * q.sw + e, c * q.sh + e, a * q.sw + c * q.sh + e]
    const ys = [f, b * q.sw + f, d * q.sh + f, b * q.sw + d * q.sh + f]
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const dx = x + 0.5 - e
        const dy = y + 0.5 - f
        const u = (d * dx - c * dy) / det
        const v = (-b * dx + a * dy) / det
        if (u < 0 || v < 0 || u >= q.sw || v >= q.sh) continue
        const o = (q.sy + Math.floor(v)) * SHEET_WIDTH + q.sx + Math.floor(u)
        const color = (sheet[o >> 1] >> ((o & 1) * 4)) & 15
        if (color) dots.push([x, y, color])
      }
  }
  return dots
}

/** Poses côte à côte dans des carrés d'au moins 80 communs à toutes (le mouvement est gardé), posées en bas. */
function strip(frames: Dot[][], pal: Uint8Array): NdsImage | null {
  if (!frames.length || frames.some((f) => !f.length)) return null
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const [x, y] of frames.flat()) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)]
  const side = Math.max(PIC_SIZE, x1 - x0 + 1, y1 - y0 + 1)
  const left = x0 - Math.floor((side - (x1 - x0 + 1)) / 2)
  const top = y1 + 1 - side
  const width = side * frames.length
  const rgba = new Uint8Array(width * side * 4)
  frames.forEach((dots, n) => {
    for (const [x, y, color] of dots) rgba.set(pal.subarray(color * 4, color * 4 + 4), ((y - top) * width + n * side + x - left) * 4)
  })
  return { width, height: side, rgba }
}

/** Portrait de face : l'image seule de la ROM, sinon les pièces montées comme en combat. */
export function gen5TrainerFront(rom: NdsRom, pic: number): NdsImage | null {
  const files = rom.narc(GEN5_TRAINER_PICS)
  const base = pic * GEN5_PIC_FILES
  if (!files[base + 7]) return null
  const pal = readPalette(files[base + 7])
  const single = still(pixels(files[base]), pal)
  if (single) return single
  const puppet = gen5TrainerPuppet(rom, GEN5_TRAINER_PICS, pic)
  return puppet ? strip([dotsAt(pixels(files[base + 1]), puppet, 0)], pal) : null
}

/** Vue de dos : bande de cinq poses carrées (repos puis lancer), comme les autres jeux. */
export function gen5TrainerBack(rom: NdsRom, pic: number): NdsImage | null {
  const files = rom.narc(GEN5_TRAINER_BACKS)
  const base = pic * GEN5_PIC_FILES
  const throwing = gen5TrainerPuppet(rom, GEN5_TRAINER_BACKS, pic, true)
  if (!throwing) return null
  const sheet = pixels(files[base + 1])
  return strip(THROW.map((t) => dotsAt(sheet, throwing, t)), readPalette(files[base + 7]))
}

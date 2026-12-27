// Images 2D et fonds des animations de combat de Platine : poses (NCER), séquences (NANR), cartes de tuiles.
import { unpacked, type NdsRom } from '../ndsRom'
import { readPalette } from '../ndsSprites'
import { canvas } from '../../../shared/dsImg'
import { cellImage, chars, drawScreen, readScreen } from './gen4UiGfx'
import { readNcer } from './gen4Gfx'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { G4Bg, G4Sheet } from '../../../shared/gen4Effect/types'

/** Séquences d'un NANR : suite de (pose, durée en images). */
export function readNanr(blob: Buffer): G4Sheet['anims'] {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RNAN' || raw.toString('latin1', 16, 20) !== 'KNBA') throw new Error('séquences DS invalides')
  const base = 24
  const count = raw.readUInt16LE(base)
  const seqAt = base + raw.readUInt32LE(base + 4)
  const frameAt = base + raw.readUInt32LE(base + 8)
  const dataAt = base + raw.readUInt32LE(base + 12)
  const out: G4Sheet['anims'] = []
  for (let s = 0; s < count; s++) {
    const e = seqAt + s * 16
    const n = raw.readUInt16LE(e)
    const mode = raw.readUInt32LE(e + 8)
    let f = frameAt + raw.readUInt32LE(e + 12)
    const frames: { cell: number; time: number }[] = []
    for (let i = 0; i < n; i++, f += 8)
      frames.push({ cell: raw.readUInt16LE(dataAt + raw.readUInt32LE(f)), time: Math.max(1, raw.readUInt16LE(f + 4)) })
    out.push({ loop: mode === 2 || mode === 4, frames })
  }
  return out
}

export interface CellMove { cell: number; time: number; x: number; y: number; sx: number; sy: number }
/** Une séquence avec les déplacements et agrandissements que la console applique à chaque image (readNanr ne garde que les poses). */
export function readNanrMoves(blob: Buffer, seq: number): CellMove[] {
  const raw = unpacked(blob)
  const { frames } = readNanr(blob)[seq]
  const base = 24
  const e = base + raw.readUInt32LE(base + 4) + seq * 16
  const kind = raw.readUInt16LE(e + 4) // 0 : pose seule, 1 : rotation, taille et place, 2 : place
  const frameAt = base + raw.readUInt32LE(base + 8) + raw.readUInt32LE(e + 12)
  const dataAt = base + raw.readUInt32LE(base + 12)
  return frames.map((f, i) => {
    const at = dataAt + raw.readUInt32LE(frameAt + i * 8)
    const move = kind === 1 ? at + 12 : kind === 2 ? at + 4 : -1
    return {
      ...f,
      x: move < 0 ? 0 : raw.readInt16LE(move),
      y: move < 0 ? 0 : raw.readInt16LE(move + 2),
      sx: kind === 1 ? raw.readInt32LE(at + 4) / 4096 : 1,
      sy: kind === 1 ? raw.readInt32LE(at + 8) / 4096 : 1
    }
  })
}

/** Feuille d'images : pose par pose, plus les séquences. */
export function sheetOf(charBlob: Buffer, plttBlob: Buffer, cellBlob: Buffer, animBlob: Buffer, bank = 0): G4Sheet {
  const pal = readPalette(plttBlob)
  const cells = readNcer(cellBlob).cells.map((c, i) =>
    c.oams.length ? cellImage(cellBlob, charBlob, pal, i, bank) : { ...canvas(1, 1), x: 0, y: 0 }
  )
  return { cells, anims: readNanr(animBlob) }
}

const DIR = 'wazaeffect/effectclact/'
/** Images d'effet : les numéros du script sont ceux des quatre archives. */
export function effectSheet(rom: NdsRom, chr: number, pltt: number, cell: number, anim: number): G4Sheet {
  return sheetOf(
    rom.narc(DIR + 'wechar.narc')[chr],
    rom.narc(DIR + 'wepltt.narc')[pltt],
    rom.narc(DIR + 'wecell.narc')[cell],
    rom.narc(DIR + 'wecellanm.narc')[anim]
  )
}

const magic = (b: Buffer | undefined): string => {
  if (!b || b.length < 8) return ''
  try {
    return unpacked(b).toString('latin1', 0, 4)
  } catch {
    return ''
  }
}

const BG_ARCHIVE = 'battle/graphic/pl_batt_bg.narc'

/** Table des fonds d'attaque : (tuiles, couleurs, carte joueur, carte adverse, carte concours), trouvée par le type des fichiers. */
export function findBgTable(rom: NdsRom): number[][] {
  const arc = rom.narc(BG_ARCHIVE)
  const kinds = arc.map(magic)
  const WANT = ['RGCN', 'RLCN', 'RCSN', 'RCSN', 'RCSN']
  let best: number[][] = []
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const fits = (o: number): boolean => o + 20 <= b.length && WANT.every((k, i) => kinds[b.readInt32LE(o + i * 4)] === k)
    for (let o = 0; o + 20 <= b.length; o += 4) {
      if (!fits(o)) continue
      const rows: number[][] = []
      let p = o
      for (; fits(p); p += 20) rows.push([0, 1, 2, 3, 4].map((i) => b.readInt32LE(p + i * 4)))
      if (rows.length > best.length) best = rows
      o = p - 4
    }
  }
  return best
}

/** Motifs des changements de stats (hausse, baisse, soin, métal) : quatre lignes (tuiles, couleurs, carte, carte). */
export function findStatTable(rom: NdsRom): number[][] {
  const kinds = rom.narc(BG_ARCHIVE).map(magic)
  const WANT = ['RGCN', 'RLCN', 'RCSN', 'RCSN']
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + 64 <= b.length; o += 4) {
      const rows = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((i) => b.readInt32LE(o + r * 16 + i * 4)))
      if (rows.every((row) => row[2] === row[3] && row.every((m, i) => kinds[m] === WANT[i]))) return rows
    }
  }
  return []
}

export function moveBg(rom: NdsRom, row: number[]): G4Bg {
  const arc = rom.narc(BG_ARCHIVE)
  const [ncgr, nclr, player, enemy] = row
  const tiles = chars(arc[ncgr])
  const pal = readPalette(arc[nclr])
  const eightBits = unpacked(arc[ncgr]).readUInt32LE(28) === 4
  // le jeu ne charge que 16 couleurs (dans sa banque à lui) : toutes les tuiles prennent celles du fichier
  const paintScreen = (m: number): G4Bg['img'] => {
    const screen = readScreen(arc[m])
    const img = canvas(screen.width * 8, screen.height * 8)
    return drawScreen(img, screen, { chars: tiles, pal, eightBits, bank: 0 }, 0, 0, screen.width, screen.height)
  }
  return { img: paintScreen(player), enemy: paintScreen(enemy) }
}

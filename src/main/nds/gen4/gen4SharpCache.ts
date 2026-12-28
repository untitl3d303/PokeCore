// Pièces nettes gardées sur le disque : <cache>/v<décor>/net/<réglage>-r<version>/<bloc>-<pièce>.png et .top.png
// (fichier vide : rien), plus .mov pour les objets à pièces mobiles. Seuls les dossiers rangés DANS net/ sont effacés.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'fs'
import { join } from 'path'
import { threadId } from 'worker_threads'
import { encodePngRgba } from '../../png'
import { SHARP_PIECE, SHARP_TILES, sharpName, type PieceSpot, type SharpImages, type SharpMotion, type SharpOptions } from '../../../shared/sharpDecor'
import type { NdsRom } from '../ndsRom'
import { blockKey, planOf, readFixed, type Ctx } from './gen4Compose'
import { BLOCK_PX, renderBlock, type BlockImage } from './gen4Render'
import { renderPiece, renderRelief } from './gen4Sharp'

/** À augmenter quand le dessin net change : les anciens dossiers ne sont plus relus. */
export const SHARP_VERSION = 3
const KEPT = 4 // réglages gardés par dossier de cache

export interface SharpPiece extends SharpImages<Buffer> {
  heavy: number // objets à pièces mobiles laissés à l'échelle 1
}

// objets mobiles d'une pièce (<...>.mov) : longueur de l'en-tête, en-tête JSON, puis les images
function packMotion(heavy: number, motion: SharpMotion<Buffer>[]): Buffer {
  const head = Buffer.from(JSON.stringify({ heavy, items: motion.map(({ png, top, ...m }) => ({ ...m, png: png.length, top: top?.length ?? 0 })) }))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return Buffer.concat([size, head, ...motion.flatMap((m) => (m.top ? [m.png, m.top] : [m.png]))])
}

function readMotion(path: string): Pick<SharpPiece, 'heavy' | 'motion'> | undefined {
  try {
    const b = readFileSync(path)
    let at = 4 + b.readUInt32LE(0)
    const head = JSON.parse(b.subarray(4, at).toString()) as { heavy: number; items: (Omit<SharpMotion, 'png' | 'top'> & { png: number; top: number })[] }
    const take = (len: number): Buffer => {
      const out = b.subarray(at, (at += len))
      if (!whole(out)) throw new Error('image abîmée')
      return out
    }
    return { heavy: head.heavy, motion: head.items.map((m) => ({ ...m, png: take(m.png), top: m.top ? take(m.top) : null })) }
  } catch {
    return undefined // manquant ou abîmé : redessiné
  }
}

const PNG_HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const PNG_END = Buffer.from([0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])
const whole = (b: Buffer): boolean => b.length > 20 && b.subarray(0, 8).equals(PNG_HEAD) && b.subarray(-12).equals(PNG_END)

// contenu d'un fichier : une image entière, rien (vide), ou undefined s'il manque ou est abîmé
function read(path: string): Buffer | null | undefined {
  if (!existsSync(path)) return undefined
  try {
    const b = readFileSync(path)
    return !b.length ? null : whole(b) ? b : undefined
  } catch {
    return undefined
  }
}

function save(path: string, data: Buffer): void {
  const tmp = `${path}.${threadId}.tmp`
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}

const opened = new Set<string>()
/** Dossier du réglage, créé ; les plus anciens, au-delà de KEPT, sont effacés. */
export function sharpDir(versionDir: string, o: SharpOptions): string {
  const net = join(versionDir, 'net')
  const name = `${sharpName(o)}-r${SHARP_VERSION}`
  const dir = join(net, name)
  if (opened.has(dir) && existsSync(dir)) return dir
  mkdirSync(dir, { recursive: true })
  const now = new Date()
  utimesSync(dir, now, now)
  const ours = new RegExp(`^k[1-8]-aa[01]-s[012]-r${SHARP_VERSION}$`)
  const others = readdirSync(net, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== name)
  const age = (n: string): number => {
    try {
      return statSync(join(net, n)).mtimeMs
    } catch {
      return 0
    }
  }
  const keep = new Set(others.filter((e) => ours.test(e.name)).map((e) => e.name).sort((a, b) => age(b) - age(a)).slice(0, KEPT - 1))
  for (const e of others) {
    if (keep.has(e.name)) continue
    try {
      rmSync(join(net, e.name), { recursive: true, force: true })
    } catch {
      // occupé : ce sera pour la prochaine fois
    }
  }
  opened.clear()
  opened.add(dir)
  return dir
}

// derniers blocs x1 relus (les 16 pièces d'un bloc s'en servent)
const recent = new Map<string, Pick<BlockImage, 'base' | 'top'>>()
export function x1Block(c: Ctx, bx: number, bz: number, key: string): Pick<BlockImage, 'base' | 'top'> {
  const name = `${c.dir}|${key}`
  let img = recent.get(name)
  if (img) recent.delete(name)
  else img = readFixed(c, bx, bz) ?? renderBlock(c.rom, c.m, bx, bz, c.areaAt, false)
  recent.set(name, img)
  if (recent.size > 6) recent.delete(recent.keys().next().value!)
  return img
}

/** Bloc et numéro de pièce d'un coin en cases de la carte ; null hors de ce que la carte dessine. */
export function pieceAt(p: ReturnType<typeof planOf>, at: PieceSpot): { bx: number; bz: number; n: number } | null {
  const bx = p.x0 + Math.floor(at.tx / 32)
  const bz = p.z0 + Math.floor(at.ty / 32)
  const drawn = p.inside.some((b) => b.x === bx && b.z === bz) || p.ring.some((b) => b.x === bx && b.z === bz) || (bz === p.z0 - 1 && bx >= p.x0 && bx <= p.x1)
  if (!drawn) return null
  const local = (v: number): number => Math.floor((((v % 32) + 32) % 32) / SHARP_TILES)
  return { bx, bz, n: local(at.ty) * (BLOCK_PX / SHARP_PIECE) + local(at.tx) }
}

/** La pièce d'une carte, relue du disque ou dessinée ; null : rien à cet endroit. */
export function composeSharp(rom: NdsRom, cacheDir: string, zone: number, at: PieceSpot, o: SharpOptions): SharpPiece | null {
  const p = planOf(rom, cacheDir, zone)
  const spot = pieceAt(p, at)
  if (!spot) return null
  const { bx, bz, n } = spot
  const key = blockKey(p.c, bx, bz)
  const file = join(sharpDir(p.c.dir, o), `${key}-${n}`)
  const png = read(file + '.png')
  if (png === null) return null
  if (png) {
    const top = read(file + '.top.png')
    const moving = readMotion(file + '.mov')
    if (top !== undefined && moving) return { png, top, ...moving, ms: 0 }
  }
  const x1 = x1Block(p.c, bx, bz, key)
  const start = performance.now() // le dessin de la pièce seul : l'automatique le mesure
  const img = renderPiece(p.c.rom, p.c.m, bx, bz, p.c.areaAt, n, o, x1)
  const out: SharpPiece | null = img && {
    png: encodePngRgba(img.size, img.size, Buffer.from(img.base.buffer)),
    top: img.top && encodePngRgba(img.size, img.size, Buffer.from(img.top.buffer)),
    heavy: img.heavy,
    motion: img.motion.map(({ width, height, base, top, ...m }) => ({ ...m, png: encodePngRgba(width, height, Buffer.from(base.buffer)), top: top && encodePngRgba(width, height, Buffer.from(top.buffer)) })),
    ms: 0
  }
  if (out) out.ms = Math.max(1, Math.round(performance.now() - start))
  if (out) save(file + '.mov', packMotion(out.heavy, out.motion))
  // la couche haute d'abord : une image présente suppose les autres fichiers écrits
  save(file + '.top.png', out?.top ?? Buffer.alloc(0))
  save(file + '.png', out?.png ?? Buffer.alloc(0))
  return out
}

/** Relief d'une pièce (cartes à brouillard), rangé à côté d'elle ; null : rien à cet endroit. */
export function composeRelief(rom: NdsRom, cacheDir: string, zone: number, at: PieceSpot, o: SharpOptions): Buffer | null {
  const p = planOf(rom, cacheDir, zone)
  const spot = pieceAt(p, at)
  if (!spot) return null
  const { bx, bz, n } = spot
  const key = blockKey(p.c, bx, bz)
  const file = join(sharpDir(p.c.dir, o), `${key}-${n}.relief.png`)
  const kept = read(file)
  if (kept !== undefined) return kept
  const img = renderRelief(p.c.rom, p.c.m, bx, bz, p.c.areaAt, n, o, x1Block(p.c, bx, bz, key))
  const png = img && encodePngRgba(img.size, img.size, Buffer.from(img.data.buffer))
  save(file, png ?? Buffer.alloc(0))
  return png
}

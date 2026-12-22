import type { TransitionKind } from '@shared/battleTransition'
import {
  BLUR_FADE,
  RIPPLE_FADE,
  SLICE_X,
  ballsAt,
  clockShape,
  clockTips,
  fadeAt,
  gridStage,
  mosaicAt,
  rippleDy,
  shuffleDy,
  swirlDx,
  waveEdge,
  weaveAt,
  whiteBars,
  wipeFrames,
  type TransitionMeta
} from '@shared/transitionFrames'

// Dessin fidèle des transitions de combat, avec les images de la ROM (cache). Hauteur 160, largeur à la proportion de la fenêtre.
const H = 160
const PIC_W = 240 // partie utile des grands motifs

export interface TransitionArt {
  meta: TransitionMeta
  pics: Record<string, HTMLImageElement | undefined>
}
export interface RomDraw {
  ctx: CanvasRenderingContext2D
  snap: HTMLCanvasElement | null
  art: TransitionArt
  side: 0 | 1 // côté de la 1re Ball
}

const mod = (v: number, n: number): number => ((v % n) + n) % n

function black(ctx: CanvasRenderingContext2D, a: number): void {
  if (a <= 0) return
  ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`
  ctx.fillRect(0, 0, ctx.canvas.width, H)
}

// Lignes de la carte décalées ; ce qui sort d'un côté revient de l'autre, comme le décor de la console.
function shiftRows(d: RomDraw, dx: (y: number) => number, dy: (y: number) => number): void {
  const { ctx, snap } = d
  if (!snap) return
  const W = ctx.canvas.width
  for (let y = 0; y < H; y++) {
    const sx = mod(dx(y), W)
    const sy = mod(y + dy(y), H)
    ctx.drawImage(snap, sx, sy, W - sx, 1, 0, y, W - sx, 1)
    if (sx) ctx.drawImage(snap, 0, sy, sx, 1, W - sx, y, sx, 1)
  }
}

// Une ligne du grand motif, centrée ; sur écran large les bords du motif sont prolongés.
function weaveRow(ctx: CanvasRenderingContext2D, pic: HTMLImageElement, y: number, dx: number): void {
  const W = ctx.canvas.width
  const x0 = Math.floor((W - PIC_W) / 2) - dx
  if (x0 > 0) ctx.drawImage(pic, 0, y, 1, 1, 0, y, x0, 1)
  ctx.drawImage(pic, 0, y, PIC_W, 1, x0, y, PIC_W, 1)
  const end = x0 + PIC_W
  if (end < W) ctx.drawImage(pic, PIC_W - 1, y, 1, 1, end, y, W - end, 1)
}

let wipes: { key: TransitionMeta; rows: [number, number][][] } | null = null

/** Image `f` de l'effet ; false = image absente du cache (dessin de secours). */
export function drawRomTransition(d: RomDraw, kind: TransitionKind, f: number): boolean {
  const { ctx, snap, art } = d
  const { meta, pics } = art
  const W = ctx.canvas.width
  const wideK = W / PIC_W // étirement des positions de la console
  ctx.imageSmoothingEnabled = false
  switch (kind) {
    case 'sliced': {
      // une ligne sur deux part à gauche, l'autre à droite ; noir derrière
      black(ctx, 1)
      if (!snap) return true
      const x = Math.round(SLICE_X[Math.min(f, SLICE_X.length - 1)] * wideK)
      for (let y = 0; y < H; y++) ctx.drawImage(snap, 0, y, W, 1, y & 1 ? -x : x, y, W, 1)
      return true
    }
    case 'wave':
      ctx.fillStyle = '#000'
      for (let y = 0; y < H; y++) {
        const x = Math.min(W, Math.round(waveEdge(y, f, wideK)))
        if (x > 0) ctx.fillRect(0, y, x, 1)
      }
      return true
    case 'clockwise': {
      const tips = clockTips(meta)
      ctx.fillStyle = '#000'
      ctx.beginPath()
      clockShape(tips[Math.min(f, tips.length - 1)]).forEach(([x, y], i) => (i ? ctx.lineTo(x * wideK, y) : ctx.moveTo(x * wideK, y)))
      ctx.fill()
      return true
    }
    case 'whiteStripes': {
      const { bars, dark } = whiteBars(f, meta)
      for (const b of bars) {
        ctx.fillStyle = `rgba(255,255,255,${b.white})`
        const x = Math.round(b.x * wideK)
        if (x < W) ctx.fillRect(x, b.y, W - x, b.h)
      }
      black(ctx, dark)
      return true
    }
    case 'swirl':
      shiftRows(d, (y) => swirlDx(y, f), () => 0)
      black(ctx, fadeAt(f, 2, 6))
      return true
    case 'shuffle':
      shiftRows(d, () => 0, (y) => shuffleDy(y, Math.max(1, f)))
      black(ctx, fadeAt(f, 2, 6))
      return true
    case 'ripple':
      shiftRows(d, () => 0, (y) => rippleDy(y, Math.max(1, f)))
      black(ctx, fadeAt(f - RIPPLE_FADE, 10, 2))
      return true
    case 'blur': {
      const n = mosaicAt(f)
      if (snap) {
        // mosaïque : chaque carré prend la couleur de son coin haut gauche
        const small = document.createElement('canvas')
        small.width = Math.ceil(W / n)
        small.height = Math.ceil(H / n)
        const g = small.getContext('2d')
        if (g) {
          g.imageSmoothingEnabled = false
          for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) g.drawImage(snap, x * n, y * n, 1, 1, x, y, 1, 1)
          ctx.drawImage(small, 0, 0, small.width * n, small.height * n)
        }
      }
      black(ctx, fadeAt(f - BLUR_FADE, 3, 2))
      return true
    }
    case 'gridSquares': {
      const pic = pics.grid
      if (!pic) return false
      const s = gridStage(f)
      for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) ctx.drawImage(pic, 0, s * 8, 8, 8, x, y, 8, 8)
      return true
    }
    case 'ballsTrail': {
      const pic = pics.ball
      if (!pic) return false
      const balls = ballsAt(f, meta.ballDelays, d.side, W)
      ctx.fillStyle = `rgb(${meta.trail.join(',')})`
      for (const b of balls) if (b.to > b.from) ctx.fillRect(b.from, b.y - 16, b.to - b.from, 32)
      for (const b of balls) {
        if (!b.visible) continue
        ctx.save()
        ctx.translate(b.x, b.y)
        ctx.rotate(b.angle)
        ctx.drawImage(pic, -16, -16)
        ctx.restore()
      }
      return true
    }
    case 'shards': {
      if (wipes?.key !== meta) wipes = { key: meta, rows: wipeFrames(meta.wipes, meta.wipeDelays) }
      const rows = wipes.rows[Math.min(f, wipes.rows.length - 1)]
      const k = W / PIC_W
      ctx.fillStyle = '#000'
      rows.forEach(([l, r], y) => {
        const a = Math.round(l * k)
        const b = Math.round(r * k)
        if (a > 0) ctx.fillRect(0, y, a, 1)
        if (b < W) ctx.fillRect(b, y, W - b, 1)
      })
      return true
    }
    case 'bigBall':
    case 'aqua':
    case 'magma': {
      const pic = kind === 'bigBall' ? pics.bigball : pics[kind]
      if (!pic) return false
      const w = weaveAt(kind, f)
      // le motif se mélange à la carte : la carte s'assombrit sous lui, puis il s'ajoute
      if (w.pattern < 1 || w.map > 0) {
        const layer = document.createElement('canvas')
        layer.width = W
        layer.height = H
        const g = layer.getContext('2d')
        if (!g) return false
        g.imageSmoothingEnabled = false
        for (let y = 0; y < H; y++) weaveRow(g, pic, y, w.dx(y))
        const shade = document.createElement('canvas')
        shade.width = W
        shade.height = H
        const s = shade.getContext('2d')
        if (!s) return false
        s.drawImage(layer, 0, 0)
        s.globalCompositeOperation = 'source-in'
        s.fillStyle = '#000'
        s.fillRect(0, 0, W, H)
        ctx.globalAlpha = 1 - w.map
        ctx.drawImage(shade, 0, 0)
        ctx.globalAlpha = w.pattern
        // addition des deux couleurs, sur une carte opaque
        ctx.globalCompositeOperation = 'lighter'
        ctx.drawImage(layer, 0, 0)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
      } else for (let y = 0; y < H; y++) weaveRow(ctx, pic, y, w.dx(y))
      if (w.radius !== null) {
        ctx.fillStyle = '#000'
        ctx.beginPath()
        ctx.rect(0, 0, W, H)
        // écran plus large que la console : cercle de départ agrandi pour partir des coins
        const wide = Math.max(1, Math.hypot(W / 2, H / 2) / Math.hypot(PIC_W / 2, H / 2))
        if (w.radius > 0) ctx.arc(W / 2, H / 2, w.radius * wide, 0, Math.PI * 2, true)
        ctx.fill('evenodd')
      }
      return true
    }
    default:
      return false
  }
}

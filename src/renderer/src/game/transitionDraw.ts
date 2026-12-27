import { SCREEN_H, SCREEN_W, type TransitionKind } from '@shared/battleTransition'

// Taille du dessin : hauteur de la console (160), largeur à la proportion de la fenêtre (16/9 -> ~284).
let W = SCREEN_W
const H = SCREEN_H
/** Largeur de dessin pour une zone d'affichage cw x ch (hauteur 160, proportion gardée). */
export function transitionWidth(cw: number, ch: number): number {
  return cw > 0 && ch > 0 ? Math.max(1, Math.round((H * cw) / ch)) : SCREEN_W
}

// Dessin des transitions d'entrée en combat (reconstitutions des effets du jeu).
// snap = image de la carte au moment du combat (pour les effets qui déforment l'écran) ; t = avancement 0..1.

// Carte du jeu (canvas Phaser), pour en prendre une image au début de la transition.
let mapCanvas: HTMLCanvasElement | null = null
export function setMapCanvas(c: HTMLCanvasElement | null): void {
  mapCanvas = c
}
// Vue en 3D placée derrière ce canvas (Unys) : elle passe d'abord dans l'image.
let backdrop: HTMLCanvasElement | null = null
export function setMapBackdrop(c: HTMLCanvasElement | null): void {
  backdrop = c
}
export function snapshotMap(width: number): HTMLCanvasElement | null {
  W = width
  if (!mapCanvas) return null
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  try {
    g.imageSmoothingEnabled = false
    // la carte remplit la fenêtre : on garde le centre, à la proportion du dessin
    const sw = Math.min(mapCanvas.width, (mapCanvas.height * W) / H)
    const sh = (sw * H) / W
    if (backdrop) {
      const k = backdrop.width / mapCanvas.width
      g.drawImage(backdrop, ((mapCanvas.width - sw) / 2) * k, ((mapCanvas.height - sh) / 2) * k, sw * k, sh * k, 0, 0, W, H)
    }
    g.drawImage(mapCanvas, (mapCanvas.width - sw) / 2, (mapCanvas.height - sh) / 2, sw, sh, 0, 0, W, H)
  } catch {
    return null
  }
  return c
}

const ease = (t: number): number => t * t
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t))

// Lignes de la carte décalées : dx(y) horizontal, sy(y) ligne source ; le fond est noir.
function rows(ctx: CanvasRenderingContext2D, snap: HTMLCanvasElement | null, dx: (y: number) => number, sy: (y: number) => number = (y) => y): void {
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, W, H)
  if (!snap) return
  for (let y = 0; y < H; y++) {
    const src = Math.max(0, Math.min(H - 1, Math.round(sy(y))))
    ctx.drawImage(snap, 0, src, W, 1, Math.round(dx(y)), y, W, 1)
  }
}

function veil(ctx: CanvasRenderingContext2D, a: number, color = '0,0,0'): void {
  if (a <= 0) return
  ctx.fillStyle = `rgba(${color},${Math.min(1, a)})`
  ctx.fillRect(0, 0, W, H)
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.arc(0, 0, r, Math.PI, 0)
  ctx.fillStyle = '#e83018'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI)
  ctx.fillStyle = '#f8f8f8'
  ctx.fill()
  ctx.fillStyle = '#202020'
  ctx.fillRect(-r, -1.5, r * 2, 3)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = '#f8f8f8'
  ctx.fill()
  ctx.restore()
}

export function drawTransition(ctx: CanvasRenderingContext2D, kind: TransitionKind, t: number, ms: number, snap: HTMLCanvasElement | null): void {
  W = ctx.canvas.width
  ctx.imageSmoothingEnabled = false
  switch (kind) {
    case 'sliced': {
      // une ligne sur deux part à gauche, l'autre à droite, de plus en plus vite
      const off = ease(t) * W * 1.05
      ctx.fillStyle = '#000'
      if (snap) rows(ctx, snap, (y) => (y % 2 ? off : -off))
      else for (let y = 0; y < H; y++) ctx.fillRect(y % 2 ? W - off : 0, y, off, 1)
      break
    }
    case 'whiteStripes': {
      // bandes blanches qui apparaissent l'une après l'autre, puis tout passe au noir
      const n = 10
      const h = H / n
      for (let i = 0; i < n; i++) {
        const a = clamp01(t * 2.2 - (i % 2 ? 0.5 : 0) - i * 0.04)
        ctx.fillStyle = `rgba(255,255,255,${a})`
        ctx.fillRect(0, i * h, W, h)
      }
      veil(ctx, (t - 0.6) / 0.4)
      break
    }
    case 'clockwise': {
      // le noir tourne autour du centre, comme une aiguille, en partant du haut
      ctx.fillStyle = '#000'
      ctx.beginPath()
      ctx.moveTo(W / 2, H / 2)
      ctx.arc(W / 2, H / 2, W, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'gridSquares': {
      // grille de carrés noirs qui grossissent depuis leur centre, en vague depuis le coin
      const s = 16
      ctx.fillStyle = '#000'
      for (let gy = 0; gy < H / s; gy++)
        for (let gx = 0; gx < W / s; gx++) {
          const k = clamp01(t * 1.8 - ((gx + gy) / (W / s + H / s)) * 0.8)
          const w = s * k
          ctx.fillRect(gx * s + (s - w) / 2, gy * s + (s - w) / 2, w, w)
        }
      break
    }
    case 'blur': {
      // l'image devient de plus en plus pixelisée puis s'éteint
      if (snap) {
        const n = 1 + Math.floor(t * 14)
        const tmp = document.createElement('canvas')
        tmp.width = Math.max(1, Math.ceil(W / n))
        tmp.height = Math.max(1, Math.ceil(H / n))
        const g = tmp.getContext('2d')
        if (g) {
          g.drawImage(snap, 0, 0, tmp.width, tmp.height)
          ctx.drawImage(tmp, 0, 0, tmp.width * n, tmp.height * n)
        }
      }
      veil(ctx, (t - 0.3) / 0.7)
      break
    }
    case 'wave': {
      const amp = 4 + t * 20
      rows(ctx, snap, (y) => Math.sin(y / 10 + ms / 70) * amp)
      veil(ctx, ease(t) * 1.1)
      break
    }
    case 'ripple': {
      const amp = 2 + t * 10
      rows(ctx, snap, () => 0, (y) => y + Math.sin(y / 5 + ms / 45) * amp)
      veil(ctx, ease(t) * 1.1)
      break
    }
    case 'swirl': {
      const amp = t * 40
      rows(ctx, snap, (y) => Math.sin(y / 14 + ms / 40) * amp)
      veil(ctx, ease(t) * 1.1)
      break
    }
    case 'shuffle': {
      const amp = t * 30
      rows(
        ctx,
        snap,
        (y) => Math.sin(y / 9 + ms / 35) * amp,
        (y) => y + Math.cos(y / 13 + ms / 50) * amp * 0.4
      )
      veil(ctx, ease(t) * 1.1)
      break
    }
    case 'ballsTrail': {
      // 5 rangées : une Ball roule (une rangée sur deux depuis la droite) et laisse du noir derrière elle
      const n = 5
      const h = H / n
      for (let i = 0; i < n; i++) {
        const p = clamp01(t * 1.5 - i * 0.1)
        const x = p * (W + h)
        const fromRight = i % 2 === 1
        ctx.fillStyle = '#000'
        if (fromRight) ctx.fillRect(W - x, i * h, x, h)
        else ctx.fillRect(0, i * h, x, h)
        if (p > 0 && p < 1) drawBall(ctx, fromRight ? W - x : x, i * h + h / 2, h / 2 - 2, (fromRight ? -1 : 1) * x / (h / 2))
      }
      break
    }
    case 'shards': {
      // coups de lame : bandes diagonales noires, chacune tracée d'un bord à l'autre, à tour de rôle
      const n = 6
      ctx.fillStyle = '#000'
      for (let k = 0; k < n; k++) {
        const p = clamp01(t * n - k)
        if (p <= 0) continue
        const band = (W + H) / n
        const a = k * band
        const b = a + band + 1
        // parallélogramme entre les droites x + y = a et x + y = b, coupé verticalement par l'avancée p
        const fromLeft = k % 2 === 0
        const cut = fromLeft ? p * W : W - p * W
        ctx.save()
        ctx.beginPath()
        if (fromLeft) ctx.rect(0, 0, cut, H)
        else ctx.rect(cut, 0, W - cut, H)
        ctx.clip()
        ctx.beginPath()
        ctx.moveTo(a, 0)
        ctx.lineTo(b, 0)
        ctx.lineTo(b - H, H)
        ctx.lineTo(a - H, H)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      break
    }
    case 'aqua':
    case 'magma':
    case 'bigBall': {
      // une grande Ball apparaît par-dessus la carte, puis le noir se referme sur elle
      const r = 70
      const show = clamp01(t / 0.35)
      ctx.fillStyle = `rgba(0,0,0,${0.85 * show})`
      ctx.fillRect(0, H / 2 - 5, W, 10)
      ctx.beginPath()
      ctx.arc(W / 2, H / 2, r * 0.32, 0, Math.PI * 2)
      ctx.fill()
      ctx.lineWidth = 8
      ctx.strokeStyle = `rgba(0,0,0,${0.85 * show})`
      ctx.beginPath()
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2)
      ctx.stroke()
      const close = clamp01((t - 0.35) / 0.65)
      if (close > 0) {
        const hole = Math.hypot(W, H) / 2 * (1 - close)
        ctx.fillStyle = '#000'
        ctx.beginPath()
        ctx.rect(0, 0, W, H)
        ctx.arc(W / 2, H / 2, hole, 0, Math.PI * 2, true)
        ctx.fill('evenodd')
      }
      break
    }
  }
  if (t >= 1) veil(ctx, 1)
}

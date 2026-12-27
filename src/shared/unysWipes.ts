// Transitions 2D de Blanc 2 : la capture de l'écran (256x192) est découpée. 2 : ondes (eau, pêche) ; 7 : cases qui se
// retournent une à une (dresseur à l'intérieur) ; 8 : vagues de cases qui s'envolent (dresseur sur le sable) ; 9 :
// colonnes qui se retournent. 30 images par seconde. Calcul pur : tout se dessine dans une image RGBA.
const W = 256
const H = 192
const FADE = 16
type Rgb = [number, number, number]

export interface Wipe {
  frames: number
  /** Image f dans `out` (256x192 RGBA). */
  draw: (f: number, out: Uint8ClampedArray) => void
}

/** Recopie un bout de la capture, étiré : (sx, sy) par pixel est donné par les trois coins d'un triangle. */
function triangle(screen: Uint8ClampedArray, out: Uint8ClampedArray, v: number[][]): void {
  const [[ax, ay, au, av], [bx, by, bu, bv], [cx, cy, cu, cv]] = v
  const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
  if (Math.abs(det) < 1e-9) return
  const x1 = Math.min(W, Math.ceil(Math.max(ax, bx, cx)))
  const y1 = Math.min(H, Math.ceil(Math.max(ay, by, cy)))
  for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y < y1; y++)
    for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x < x1; x++) {
      const s = ((x + 0.5 - ax) * (cy - ay) - (cx - ax) * (y + 0.5 - ay)) / det
      const t = ((bx - ax) * (y + 0.5 - ay) - (x + 0.5 - ax) * (by - ay)) / det
      if (s < -0.001 || t < -0.001 || s + t > 1.001) continue
      const u = Math.max(0, Math.min(W - 1, Math.floor(au + (bu - au) * s + (cu - au) * t)))
      const w = Math.max(0, Math.min(H - 1, Math.floor(av + (bv - av) * s + (cv - av) * t)))
      const [to, from] = [(y * W + x) * 4, (w * W + u) * 4]
      for (let k = 0; k < 3; k++) out[to + k] = screen[from + k]
      out[to + 3] = 255
    }
}

function fill(out: Uint8ClampedArray, c: Rgb): void {
  for (let i = 0; i < out.length; i += 4) out.set([c[0], c[1], c[2], 255], i)
}

function fade(out: Uint8ClampedArray, to: number, k: number): void {
  if (k <= 0) return
  for (let i = 0; i < out.length; i += 4) for (let n = 0; n < 3; n++) out[i + n] += (to - out[i + n]) * Math.min(1, k)
}

/** Une case : son coin, le demi-tour fait (radians) et le décalage vers la droite. */
interface Cell {
  turn: number
  x: number
}

/** Déroule les cases image par image ; `step` rend vrai quand toutes ont fini. */
function grid(screen: Uint8ClampedArray, size: number, white: boolean, step: (cells: Cell[], f: number) => boolean): Wipe {
  const [cols, rows] = [W / size, H / size]
  const cells: Cell[] = Array.from({ length: cols * rows }, () => ({ turn: 0, x: 0 }))
  const states: Cell[][] = []
  for (let f = 0, done = false; !done && f < 600; f++) {
    done = step(cells, f)
    states.push(cells.map((c) => ({ ...c })))
  }
  const back: Rgb = white ? [255, 255, 255] : [0, 0, 0]
  return {
    frames: states.length + FADE,
    draw: (f, out) => {
      fill(out, back)
      states[Math.max(0, Math.min(states.length - 1, Math.floor(f)))].forEach((c, i) => {
        const half = (Math.cos(c.turn) * size) / 2
        if (half <= 0.5) return // retournée : sa face arrière n'est pas dessinée
        const [u, v] = [(i % cols) * size, Math.floor(i / cols) * size]
        const mid = u + size / 2 + c.x
        const corner = (dx: number, dy: number): number[] => [mid + dx * half, v + dy * size, u + ((dx + 1) / 2) * size, v + dy * size]
        triangle(screen, out, [corner(-1, 0), corner(1, 0), corner(1, 1)])
        triangle(screen, out, [corner(-1, 0), corner(1, 1), corner(-1, 1)])
      })
      fade(out, white ? 255 : 0, (f - states.length) / FADE)
    }
  }
}

/** Effet 7 : une case de 32 de plus à chaque image ; elle fait un tour et demi. */
function squares(screen: Uint8ClampedArray): Wipe {
  const age: number[] = []
  return grid(screen, 32, false, (cells, f) => {
    if (f < cells.length) age[f] = 0
    let done = 0
    age.forEach((_, i) => {
      // un tour (16 images), puis un demi-tour (8)
      const a = ++age[i]
      cells[i].turn = (Math.min(24, a) * Math.PI) / 8
      if (a > 25) done++
    })
    return done === cells.length
  })
}

/** Effet 9 : une colonne de 16 toutes les deux images, un demi-tour en 64 images. */
function columns(screen: Uint8ClampedArray): Wipe {
  const cols = W / 16
  return grid(screen, 16, true, (cells, f) => {
    cells.forEach((c, i) => {
      const a = f - (i % cols) * 2 + 1
      if (a > 0) c.turn = (Math.min(64, a) * Math.PI) / 64
    })
    return f >= (cols - 1) * 2 + 64
  })
}

/** Effet 8 : des vagues partent de trois cases, une toutes les deux images ; chaque case file à droite en tournant. */
function waves(screen: Uint8ClampedArray): Wipe {
  const [cols, rows] = [W / 16, H / 16]
  const born: (number | undefined)[] = []
  let next = [51, 149, 91]
  return grid(screen, 16, true, (cells, f) => {
    if (f % 2 === 0 && next.length) {
      for (const i of next) born[i] = f
      const around = next.flatMap((i) => {
        const [x, y] = [i % cols, Math.floor(i / cols)]
        return [[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]].filter(([a, b]) => a >= 0 && a < cols && b >= 0 && b < rows).map(([a, b]) => b * cols + a)
      })
      next = [...new Set(around)].filter((i) => born[i] === undefined)
    }
    let done = 0
    cells.forEach((c, i) => {
      if (born[i] === undefined) return
      const a = f - born[i]! + 1
      // vitesse 1, puis un de plus à chaque image, jusqu'à ce que le centre passe le bord (128 à droite du milieu)
      const left = (i % cols) * 16 - (W / 2 - 8)
      let moved = 0
      for (let n = 1; n <= a && left + moved < W; n++) moved += n
      c.x = moved
      c.turn = (Math.min(64, a) * Math.PI) / 64
      if (left + moved >= W) done++
    })
    return done === cells.length
  })
}

const COLS = 33
const ROWS = 25
const ONE = 4096 // virgule fixe du jeu

/** Effet 2 : sept gouttes au milieu d'une nappe de 32x24 cases, puis le blanc. */
function ripple(screen: Uint8ClampedArray): Wipe {
  const z = new Int32Array(COLS * ROWS)
  const speed = new Int32Array(COLS * ROWS)
  const states: Int32Array[] = []
  const whiteFrom = 50
  let drops = 7
  let timer = 0
  for (let f = 0; f < 200; f++) {
    if (drops > 0 && timer === 0) {
      z[Math.floor(ROWS / 2) * COLS + Math.floor(COLS / 2)] = ONE / 4
      timer = 8
      if (--drops === 0) {
        states.push(z.slice())
        break
      }
    } else timer--
    const before = z.slice()
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x
        const sum = (x > 0 ? before[i - 1] : 0) + (x < COLS - 1 ? before[i + 1] : 0) + (y > 0 ? before[i - COLS] : 0) + (y < ROWS - 1 ? before[i + COLS] : 0)
        speed[i] += Math.trunc(sum / 4) - z[i]
        z[i] = Math.max(-ONE, Math.min(ONE, z[i] + speed[i]))
        if (x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1) z[i] = 0
      }
    states.push(z.slice())
  }
  const frames = Math.max(states.length + 6, whiteFrom + FADE)
  return {
    frames,
    draw: (f, out) => {
      fill(out, [132, 132, 132])
      const s = states[Math.max(0, Math.min(states.length - 1, Math.floor(f)))]
      // caméra à 33, ouverture 40° : une case = 8 pixels à plat ; la hauteur (64 au plus) grossit ce qui s'approche
      const vertex = (x: number, y: number): number[] => {
        const k = 33 / Math.max(1, 33 - (s[y * COLS + x] / ONE) * 64)
        return [W / 2 + (x - 16) * 8 * k, H / 2 + (y - 12) * 8 * k, x * 8, y * 8]
      }
      for (let y = 0; y < ROWS - 1; y++)
        for (let x = 0; x < COLS - 1; x++) {
          const [a, b, c, d] = [vertex(x, y), vertex(x + 1, y), vertex(x + 1, y + 1), vertex(x, y + 1)]
          triangle(screen, out, [a, b, c])
          triangle(screen, out, [a, c, d])
        }
      fade(out, 255, (f - whiteFrom) / FADE)
    }
  }
}

export function unysWipe(effect: number, screen: Uint8ClampedArray): Wipe {
  return effect === 2 ? ripple(screen) : effect === 7 ? squares(screen) : effect === 8 ? waves(screen) : columns(screen)
}

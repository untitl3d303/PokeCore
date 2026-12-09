// Génère l'échelle de 11 tons (du plus clair au plus foncé) d'un thème « Perso » à partir d'une couleur de fond.
export interface Hsl {
  h: number // 0-360
  s: number // 0-100
  l: number // 0-100
}

export function normalizeHex(hex: string, fallback = '#111113'): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return fallback
  let v = m[1].toLowerCase()
  if (v.length === 3) v = v.split('').map((c) => c + c).join('')
  return `#${v}`
}

export function hexToHsl(hex: string): Hsl {
  const v = normalizeHex(hex)
  const r = parseInt(v.slice(1, 3), 16) / 255
  const g = parseInt(v.slice(3, 5), 16) / 255
  const b = parseInt(v.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  let h = 0
  let s = 0
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1))
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: s * 100, l: l * 100 }
}

export function hslToHex({ h, s, l }: Hsl): string {
  const S = Math.min(100, Math.max(0, s)) / 100
  const L = Math.min(100, Math.max(0, l)) / 100
  const c = (1 - Math.abs(2 * L - 1)) * S
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = L - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (n: number): string => Math.round((n + m) * 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

// Progression le long de l'échelle : 0 = ton 50, 1 = ton 950 (= la couleur de fond choisie).
const CURVE = [0, 0.04, 0.12, 0.22, 0.36, 0.52, 0.68, 0.8, 0.9, 0.96, 1]

export function buildScale(bgHex: string): string[] {
  const bg = hexToHsl(bgHex)
  const light = bg.l > 50 // fond clair : l'échelle est inversée (50 = très foncé), comme le thème Clair
  const start = light ? 3 : 97
  return CURVE.map((t) =>
    hslToHex({ h: bg.h, s: bg.s * (0.35 + 0.65 * t), l: start + (bg.l - start) * t })
  )
}

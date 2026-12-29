// Hasard à graine et bruits raccordables : la base des images de détail et des semis. Calcul pur.

export function hasard(graine: number): () => number {
  let s = graine >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** bruit doux raccordable : `pas` cases sur la largeur */
export function bruit(n: number, pas: number, alea: () => number): Float32Array {
  const g = Float32Array.from({ length: pas * pas }, alea)
  const out = new Float32Array(n * n)
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * pas, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty)
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * pas, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx)
      const a = g[(iy % pas) * pas + (ix % pas)], b = g[(iy % pas) * pas + ((ix + 1) % pas)]
      const c = g[((iy + 1) % pas) * pas + (ix % pas)], d = g[((iy + 1) % pas) * pas + ((ix + 1) % pas)]
      out[y * n + x] = a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy
    }
  }
  return out
}

export function somme(n: number, octaves: [number, number][], alea: () => number): Float32Array {
  const out = new Float32Array(n * n)
  let total = 0
  for (const [pas, poids] of octaves) {
    const b = bruit(n, pas, alea)
    for (let i = 0; i < out.length; i++) out[i] += b[i] * poids
    total += poids
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

export function emballer(n: number, ton: Float32Array, haut: Float32Array, pente: number): Uint8Array {
  let m = 0
  for (const v of ton) m += v
  m /= ton.length
  const out = new Uint8Array(n * n * 4)
  const octet = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)))
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const dx = haut[y * n + ((x + 1) % n)] - haut[y * n + ((x + n - 1) % n)]
      const dz = haut[((y + 1) % n) * n + x] - haut[((y + n - 1) % n) * n + x]
      out[i * 4] = octet((ton[i] / m) * 0.5)
      out[i * 4 + 1] = octet(haut[i])
      out[i * 4 + 2] = octet(0.5 - dx * pente)
      out[i * 4 + 3] = octet(0.5 - dz * pente)
    }
  return out
}

/** quatre bruits doux indépendants, raccordables */
export function bruits(n = 256): Uint8Array {
  const alea = hasard(101)
  const out = new Uint8Array(n * n * 4)
  for (let c = 0; c < 4; c++) {
    const b = somme(n, [[8, 0.5], [16, 0.25], [32, 0.15], [64, 0.1]], alea)
    let lo = 1, hi = 0
    for (const v of b) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    for (let i = 0; i < n * n; i++) out[i * 4 + c] = Math.round(((b[i] - lo) / (hi - lo)) * 255)
  }
  return out
}

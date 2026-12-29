// Images de détail de la nature (herbe, terre, cimes), raccordables. Format : R = teinte, G = hauteur, B et A = pentes.
import { bruit, emballer, hasard, somme } from './noise'

/** pelouse vue de dessus : des milliers de brins couchés, les plus hauts par-dessus */
export function herbe(n = 1024): Uint8Array {
  const alea = hasard(7)
  const fond = somme(n, [[16, 0.6], [64, 0.4]], alea)
  const touffes = bruit(n, 24, alea)
  const haut = new Float32Array(n * n), ton = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) { haut[i] = fond[i] * 0.18; ton[i] = 0.42 + fond[i] * 0.2 }
  for (let b = 0; b < 26000; b++) {
    const x0 = alea() * n, y0 = alea() * n
    const t = touffes[(Math.floor(y0) % n) * n + (Math.floor(x0) % n)]
    const a = alea() * 6.2832, long = 14 + alea() * 34 + t * 14, larg = 1.3 + alea() * 1.9
    const h0 = 0.1 + alea() * 0.3 + t * 0.25, h1 = h0 + 0.2 + alea() * 0.35
    const teinte = 0.62 + alea() * 0.6, courbe = (alea() - 0.5) * 1.1
    let x = x0, y = y0, d = a
    const pas = Math.ceil(long)
    for (let k = 0; k <= pas; k++) {
      const f = k / pas, demi = Math.max(0.6, larg * (1 - f * f))
      const cx = -Math.sin(d), cy = Math.cos(d)
      for (let s = -Math.ceil(demi); s <= Math.ceil(demi); s++) {
        if (Math.abs(s) > demi) continue
        const px = ((Math.round(x + cx * s) % n) + n) % n, py = ((Math.round(y + cy * s) % n) + n) % n
        const i = py * n + px
        const h = h0 + (h1 - h0) * f - (Math.abs(s) / (demi + 0.01)) * 0.07
        if (h > haut[i]) { haut[i] = h; ton[i] = teinte * (0.62 + 0.62 * f) * (s === 0 ? 1.08 : 1) }
      }
      x += Math.cos(d); y += Math.sin(d); d += courbe / pas
    }
  }
  return emballer(n, ton, haut, 1.4)
}

/** terre battue : grains, mottes, cailloux enfoncés et fines craquelures */
export function terre(n = 1024): Uint8Array {
  const alea = hasard(23)
  const mottes = somme(n, [[7, 0.5], [19, 0.3], [53, 0.2]], alea)
  const grain = somme(n, [[128, 0.5], [256, 0.35], [512, 0.15]], alea)
  const fente = somme(n, [[11, 0.65], [37, 0.35]], alea)
  const haut = new Float32Array(n * n), ton = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    const f = Math.max(0, 1 - Math.abs(fente[i] - 0.5) * 55) * Math.max(0, mottes[i] * 2 - 0.8)
    haut[i] = mottes[i] * 0.45 + grain[i] * 0.16 - f * 0.12
    ton[i] = 0.74 + mottes[i] * 0.36 + (grain[i] - 0.5) * 0.75 - f * 0.28
  }
  const caillou = (rmin: number, rmax: number, combien: number): void => {
    for (let c = 0; c < combien; c++) {
      const x = alea() * n, y = alea() * n, r = rmin + Math.pow(alea(), 3) * (rmax - rmin)
      const ang = alea() * 6.2832, ca = Math.cos(ang), sa = Math.sin(ang), plat = 0.6 + alea() * 0.4
      const teinte = 0.82 + alea() * 0.55, base = haut[(Math.floor(y) % n) * n + (Math.floor(x) % n)]
      const R = Math.ceil(r * 1.5)
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const u = (dx * ca + dy * sa) / r, v = (-dx * sa + dy * ca) / (r * plat)
          const i = ((((Math.round(y) + dy) % n) + n) % n) * n + ((((Math.round(x) + dx) % n) + n) % n)
          const q = u * u + v * v + (grain[i] - 0.5) * 0.9
          if (q < 1) {
            const h = base + Math.sqrt(1 - Math.max(q, 0)) * (r / rmax) * 0.34 + 0.05
            if (h > haut[i]) { haut[i] = h; ton[i] = teinte * (0.9 + (grain[i] - 0.5) * 0.6) }
          } else if (q < 1.9 && dx + dy > 0) ton[i] *= 0.9 + 0.1 * ((q - 1) / 0.9) // creux de contact
        }
    }
  }
  caillou(2, 6, 2600)
  caillou(5, 17, 260)
  return emballer(n, ton, haut, 2.6)
}

/** forêt vue de loin : des cimes rondes et grumeleuses qui se recouvrent */
export function canopee(n = 1024): Uint8Array {
  const alea = hasard(77)
  const grain = somme(n, [[64, 0.45], [128, 0.35], [256, 0.2]], alea)
  const haut = new Float32Array(n * n), ton = new Float32Array(n * n).fill(0.5)
  for (let c = 0; c < 2600; c++) {
    const x = alea() * n, y = alea() * n, r = 9 + Math.pow(alea(), 2) * 30, base = alea() * 0.5, teinte = 0.8 + alea() * 0.45
    const R = Math.ceil(r * 1.3)
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const i = ((((Math.round(y) + dy) % n) + n) % n) * n + ((((Math.round(x) + dx) % n) + n) % n)
        const q = (dx * dx + dy * dy) / (r * r) + (grain[i] - 0.5) * 2.2
        if (q >= 1) continue
        const h = base + Math.sqrt(1 - Math.max(q, 0)) * 0.45 + (grain[i] - 0.5) * 0.25
        // le haut de chaque cime prend le jour (l'image monte comme le monde)
        if (h > haut[i]) { haut[i] = h; ton[i] = teinte * (0.82 + (0.38 * dy) / r + (grain[i] - 0.5) * 0.9) }
      }
  }
  return emballer(n, ton, haut, 1.5)
}

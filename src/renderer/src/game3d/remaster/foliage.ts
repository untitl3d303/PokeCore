// Feuilles, fleurs et folioles en volume devant les cartes peintes de la ROM, lues dans leurs textures. Calcul pur.
import { hasard } from './noise'
import { frac, melange, texel, triangles, type Morceau, type Tri } from './triangles'

/**
 * Feuilles en volume devant les cartes peintes. Par instance (12 nombres) : position, longueur, direction de face,
 * tirage, couleur lue dans la ROM, sorte (0 feuille, 1 pétale de fleur).
 */
export function feuillage(morceaux: Morceau[], budget: number, toutes = false): Float32Array {
  const alea = hasard(31)
  const tous: { tr: Tri; m: Morceau; taille: number; bombe: number; poids: number }[] = []
  for (const m of morceaux)
    for (const tr of triangles(m.sub)) {
      if (tr.aireUv < 1e-6) continue
      // taille d'un texel dans le monde : les feuilles en couvrent environ cinq
      const texelMonde = Math.sqrt(tr.aire / (tr.aireUv * m.image.width * m.image.height))
      const taille = Math.max(8, Math.min(52, texelMonde * 3.1))
      tous.push({ tr, m, taille, bombe: taille * 3.0, poids: tr.aire / (taille * taille * 0.13) })
    }
  const total = tous.reduce((s, x) => s + x.poids, 0)
  const k = Math.min(1, budget / total)
  const out: number[] = []
  for (const { tr, m, taille, bombe, poids } of tous) {
    const combien = Math.round(poids * k)
    const grossir = 1 / Math.sqrt(Math.max(k, 0.3))
    for (let i = 0; i < combien; i++) {
      let a = alea(), b = alea()
      if (a + b > 1) { a = 1 - a; b = 1 - b }
      const uv = melange(tr.t, a, b)
      const [r, g, bl, al] = texel(m.image, uv[0], uv[1])
      if (al < 0.85) continue
      if (/yasi/.test(m.nom) && frac(uv[1]) < 0.62) continue
      const rouge = !toutes && !/sansfleur/.test(m.nom) && r > 0.45 && r > g * 1.45
      const vert = g > r * 1.04 && g > bl * 0.8 && g > 0.12
      if (!vert && !rouge && !(toutes && Math.max(r, g, bl) > 0.3 && Math.max(r, g, bl) > Math.min(r, g, bl) * 1.5)) continue
      // rien ne pousse devant une fleur
      let fleur = false
      for (let d = 0; d < 6; d++) fleur ||= blanche(texel(m.image, uv[0] + (Math.cos(d * 1.047) * 9) / m.image.width, uv[1] + (Math.sin(d * 1.047) * 9) / m.image.height))
      if (fleur && alea() < 0.85) continue
      // au bord de la découpe les feuilles restent collées à la carte ; au cœur du feuillage elles ressortent
      let dedans = 0
      for (let d = 0; d < 8; d++) {
        const an = d * 0.785
        dedans += texel(m.image, uv[0] + (Math.cos(an) * 7) / m.image.width, uv[1] + (Math.sin(an) * 7) / m.image.height)[3] > 0.5 ? 0.125 : 0
      }
      const p = melange(tr.p, a, b), c = melange(tr.c, a, b)
      const h = rouge ? 1.1 : Math.pow(alea(), 0.8)
      const sortie = bombe * h * (0.15 + 0.85 * dedans * dedans)
      const face = [tr.n[0] + (alea() - 0.5) * 1.5, tr.n[1] + (alea() - 0.25) * 1.3, tr.n[2] + (alea() - 0.5) * 1.5]
      const lf = Math.hypot(face[0], face[1], face[2]) || 1
      const y = Math.max(2, p[1] + (alea() - 0.5) * taille)
      const ombre = 0.40 + 0.75 * h
      if (rouge) {
        for (let q = 0; q < 5; q++)
          out.push(p[0] + tr.n[0] * sortie, y, p[2] + tr.n[2] * sortie, taille * 0.75, tr.n[0], tr.n[1] + 0.25, tr.n[2], q / 5, r * c[0], g * c[1], bl * c[2], 1)
      } else
        out.push(p[0] + tr.n[0] * sortie, y, p[2] + tr.n[2] * sortie, taille * grossir * (0.75 + alea() * 0.7), face[0] / lf, face[1] / lf, face[2] / lf, alea(), r * c[0] * ombre, g * c[1] * ombre, bl * c[2] * ombre, 0)
    }
  }
  for (const m of morceaux) if (!/sansfleur/.test(m.nom)) corolles(m, out)
  for (const m of morceaux) if (/yasi/.test(m.nom)) folioles(m, out)
  return new Float32Array(out)
}

const blanche = (c: number[]): boolean => c[3] > 0.8 && c[0] > 0.7 && c[1] > 0.7 && c[2] > 0.6

/** repère les taches blanches de la texture et pose une fleur à cinq pétales sur chacune */
function corolles(m: Morceau, out: number[]): void {
  const { width: w, height: h, rgba } = m.image
  const est = (i: number): boolean => rgba[i * 4 + 3] > 200 && rgba[i * 4] > 178 && rgba[i * 4 + 1] > 178 && rgba[i * 4 + 2] > 150
  const vu = new Uint8Array(w * h)
  const taches: number[][] = []
  for (let i = 0; i < w * h; i++) {
    if (vu[i] || !est(i)) continue
    const pile = [i]
    vu[i] = 1
    let n = 0, sx = 0, sy = 0
    while (pile.length) {
      const k = pile.pop()!
      n++; sx += k % w; sy += Math.floor(k / w)
      for (const v of [k - 1, k + 1, k - w, k + w]) if (v >= 0 && v < w * h && !vu[v] && est(v)) { vu[v] = 1; pile.push(v) }
    }
    if (n >= 12 && n < 900) taches.push([(sx / n + 0.5) / w, (sy / n + 0.5) / h, Math.sqrt(n)])
  }
  for (const tr of triangles(m.sub))
    for (const [u, v, rayon] of taches)
      for (let k = Math.floor(Math.min(...tr.t.map((t) => t[0])) - 1); k <= Math.max(...tr.t.map((t) => t[0])); k++) {
        const [a0, a1, a2] = tr.t
        const det = (a1[0] - a0[0]) * (a2[1] - a0[1]) - (a2[0] - a0[0]) * (a1[1] - a0[1])
        const a = ((u + k - a0[0]) * (a2[1] - a0[1]) - (a2[0] - a0[0]) * (v - a0[1])) / det
        const b = ((a1[0] - a0[0]) * (v - a0[1]) - (u + k - a0[0]) * (a1[1] - a0[1])) / det
        if (a < 0 || b < 0 || a + b > 1) continue
        const p = melange(tr.p, a, b)
        const monde = Math.sqrt(tr.aire / (tr.aireUv * w * h))
        const taille = rayon * monde * 1.25, sortie = taille * 2.6
        for (let q = 0; q < 5; q++)
          out.push(p[0] + tr.n[0] * sortie, p[1], p[2] + tr.n[2] * sortie, taille, tr.n[0], tr.n[1] + 0.3, tr.n[2], q / 5 + rayon * 0.01, 0.97, 0.95, 0.90, 1)
        for (let q = 0; q < 3; q++)
          out.push(p[0] + tr.n[0] * (sortie + 2), p[1], p[2] + tr.n[2] * (sortie + 2), taille * 0.34, tr.n[0], tr.n[1] + 0.3, tr.n[2], q / 3, 0.95, 0.72, 0.12, 1)
      }
}

/** folioles : l'axe de la palme dessinée est lu autour du point, chaque foliole s'en écarte en retombant */
function folioles(m: Morceau, out: number[]): void {
  const alea = hasard(59)
  const { width: w, height: h } = m.image
  for (const tr of triangles(m.sub)) {
    const [a0, a1, a2] = tr.t
    const det = (a1[0] - a0[0]) * (a2[1] - a0[1]) - (a2[0] - a0[0]) * (a1[1] - a0[1])
    if (Math.abs(det) < 1e-6) continue
    const Pu = [0, 1, 2].map((k) => ((tr.p[1][k] - tr.p[0][k]) * (a2[1] - a0[1]) - (tr.p[2][k] - tr.p[0][k]) * (a1[1] - a0[1])) / det)
    const Pv = [0, 1, 2].map((k) => ((tr.p[2][k] - tr.p[0][k]) * (a1[0] - a0[0]) - (tr.p[1][k] - tr.p[0][k]) * (a2[0] - a0[0])) / det)
    const monde = Math.sqrt(tr.aire / (tr.aireUv * w * h))
    const combien = Math.round((tr.aireUv * w * h) / 4)
    for (let n = 0; n < combien; n++) {
      let a = alea(), b = alea()
      if (a + b > 1) { a = 1 - a; b = 1 - b }
      const uv = melange(tr.t, a, b)
      if (frac(uv[1]) >= 0.62) continue
      const [r, g, bl, al] = texel(m.image, uv[0], uv[1])
      if (al < 0.6 || g < r * 1.55 || frac(uv[1]) < 0.22) continue
      let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, q = 0
      for (let dy = -6; dy <= 6; dy++)
        for (let dx = -6; dx <= 6; dx++) {
          const c = texel(m.image, uv[0] + dx / w, uv[1] + dy / h)
          if (c[3] < 0.5) continue
          q++; sx += dx; sy += dy; sxx += dx * dx; sxy += dx * dy; syy += dy * dy
        }
      const mx = sx / q, my = sy / q
      const ang = 0.5 * Math.atan2(2 * (sxy / q - mx * my), sxx / q - mx * mx - (syy / q - my * my))
      let ax = Math.cos(ang), ay = Math.sin(ang)
      // vers la pointe : en s'éloignant du cœur de la palme (milieu haut de la moitié de texture)
      if (ax * (frac(uv[0]) - 0.5) + ay * (frac(uv[1]) - 0.33) < 0) { ax = -ax; ay = -ay }
      const cote = -mx * -ay + -my * ax > 0 ? 1 : -1
      const dx = ax * 0.62 - ay * cote * 0.78, dy = ay * 0.62 + ax * cote * 0.78
      const dir = [0, 1, 2].map((k) => (dx / w) * Pu[k] + (dy / h) * Pv[k])
      const l = Math.hypot(dir[0], dir[1], dir[2]) || 1
      const p = melange(tr.p, a, b), c = melange(tr.c, a, b)
      const sortie = monde * (1 + alea() * 4), ombre = 0.7 + alea() * 0.6
      out.push(p[0] + tr.n[0] * sortie, p[1], p[2] + tr.n[2] * sortie, monde * (6 + alea() * 5), dir[0] / l, dir[1] / l - 0.25, dir[2] / l, alea(), r * c[0] * ombre, g * c[1] * ombre, bl * c[2] * ombre, 2)
    }
  }
}

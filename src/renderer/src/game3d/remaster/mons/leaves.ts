import type { Model } from '../../../../../shared/n3ds/types'
import type { Images, Leaves } from './types'
// plantes : nervure centrale de chaque feuille (lue dans la texture de la ROM), centre de la fleur, matières à pétales
export function plante(model: Model, textures: Images): Leaves {
  const nerv: number[] = [], petales = new Set<string>()
  let feuille = 0, nf = 0, cx = 0, cz = 0, nc = 0
  const vert = (r: number, g: number, b: number): boolean => g > r * 1.12 && g > b * 1.1 && g > 60
  const rose = (r: number, g: number, b: number): boolean => r > g * 1.35 && r > 150
  const l = (d: Uint8Array, i: number): number => (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255
  for (const mat of model.materials) {
    const u = mat.textures[0], t = u && textures[u.texture]
    if (!t?.rgba || !/Body/.test(mat.name)) continue
    const { width: W, height: H, rgba: d } = t, V = new Uint8Array(W * H)
    let nr = 0, plein = 0
    for (let i = 0; i < W * H; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (r + g + b > 60) plein++; if (vert(r, g, b)) { V[i] = 1; feuille += l(d, i * 4); nf++ } else if (rose(r, g, b)) nr++ }
    if (nr / plein > 0.25 || (/kurumiru/i.test(mat.name) && model.bones.some((b) => /pm0188/.test(b.name)))) petales.add(mat.name)
    if (nerv.length) continue
    // colonnes où un trait sombre court sur une bonne longueur
    const e = Math.round(W / 42), force: { n: number; a: number; b: number }[] = []
    for (let x = 0; x < W; x++) { let n = 0, a = H, b = 0; for (let y = 0; y < H; y++) { if (x < e || x >= W - e || !V[y * W + x] || !V[y * W + x - e] || !V[y * W + x + e]) continue; const c = l(d, (y * W + x) * 4), m = (l(d, (y * W + x - e) * 4) + l(d, (y * W + x + e) * 4)) / 2; if (c < m * 0.88) { n++; a = Math.min(a, y); b = Math.max(b, y) } } force.push({ n, a, b }) }
    for (let x = 0; x < W && nerv.length < 32; x++) {
      const f = force[x]
      if (f.n < H * 0.14 || force.slice(Math.max(0, x - 8), x + 9).some((q, k) => q.n > f.n || (q.n === f.n && Math.max(0, x - 8) + k < x))) continue
      let a = f.a, b = f.b
      while (a > 0 && V[(a - 1) * W + x]) a--
      while (b < H - 1 && V[(b + 1) * W + x]) b++
      // pied de la feuille : la partie la plus sombre du limbe
      let pied = a, bas = 99, haut = 0
      for (let y = a + 6; y < b - 6; y++) { let s = 0; for (let k = -5; k <= 5; k++) s += l(d, ((y + k) * W + x + e * 2) * 4) + l(d, ((y + k) * W + x - e * 2) * 4); if (s < bas) { bas = s; pied = y } haut = Math.max(haut, s) }
      if (bas > haut * 0.9) pied = a; else { let p = pied, q = pied; const som = (y: number): number => l(d, (y * W + x + e * 2) * 4); while (p > a && som(p) < bas / 22 * 1.08) p--; while (q < b && som(q) < bas / 22 * 1.08) q++; pied = (p + q) / 2 }
      nerv.push((x + 0.5) / W, a / H, b / H, pied / H)
    }
  }
  for (const me of model.meshes) for (const s of me.subMeshes) if (petales.has(s.material)) for (let v = 0; v < s.vertexCount; v++) { cx += s.positions[v * 3]; cz += s.positions[v * 3 + 2]; nc++ }
  while (nerv.length < 32) nerv.push(0, 0, 0, 0)
  return { nerv: new Float32Array(nerv.slice(0, 32)), petales, feuille: nf ? feuille / nf : 0.6, centre: nc ? [cx / nc, cz / nc] : [0, 0] }
}

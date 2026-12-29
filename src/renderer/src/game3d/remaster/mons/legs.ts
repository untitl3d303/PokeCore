import type { Model } from '../../../../../shared/n3ds/types'
type V = number[]
const ec = (a: V, b: V): number => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z }
// Pattes : repère et distance le long de la jambe puis des doigts, rangés dans la couleur des sommets.
/** pattes : repère et distance le long de la jambe puis des doigts (rangés dans la couleur des sommets, avant le chargement) */
export function pattes(model: Model, H: number): void {
  const subs = model.meshes.flatMap((m) => m.subMeshes), id = new Map<string, number>(), P: V[] = [], vo: number[][] = [], vois: Set<number>[] = [], src: number[] = [], pied = new Set<number>()
  for (const s of subs) { const l: number[] = []; for (let v = 0; v < s.vertexCount; v++) { const p = [0, 1, 2].map((k) => s.positions[v * 3 + k]), k = p.map((c) => Math.round((c / H) * 2500)).join(); let i = id.get(k); if (i === undefined) { i = P.length; id.set(k, i); P.push(p); vois.push(new Set()) } l.push(i); if (/toe|foot|leg/i.test(model.bones[s.bones[s.boneIndices[v * 4]]]?.name ?? '')) pied.add(i); if (/thigh/i.test(model.bones[s.bones[s.boneIndices[v * 4]]]?.name ?? '') && s.boneWeights[v * 4] > 0.5) src.push(i) } vo.push(l)
    for (let t = 0; t < s.indices.length; t += 3) { const [a, b, c] = [l[s.indices[t]], l[s.indices[t + 1]], l[s.indices[t + 2]]]; if (!vois[a] || !vois[b] || !vois[c]) continue; vois[a].add(b).add(c); vois[b].add(a).add(c); vois[c].add(a).add(b) } }
  const d = new Float64Array(P.length).fill(Infinity); let file = src; for (const i of src) d[i] = 0
  const marche = (): void => { while (file.length) { const suite = new Set<number>(); for (const i of file) for (const j of vois[i]) { const q = d[i] + Math.sqrt(ec(P[i], P[j])); if (q < d[j] - 1e-6) { d[j] = q; suite.add(j) } } file = [...suite] } }
  marche()
  // patte détachée du corps : on part de son point le plus haut
  for (let t = 0; t < 30; t++) { let h = -1; for (let i = 0; i < P.length; i++) if (pied.has(i) && d[i] === Infinity && (h < 0 || P[i][1] > P[h][1])) h = i; if (h < 0) break; const c = P[h]; for (const i of pied) if (d[i] === Infinity && P[i][1] > c[1] - H * 0.004 && Math.abs(P[i][0] - c[0]) < H * 0.08) { d[i] = 0; file.push(i) } marche() }
  subs.forEach((s, m) => { for (let v = 0; v < s.vertexCount; v++) { let w = 0, h = 0; for (let k = 0; k < 4; k++) { const n = model.bones[s.bones[s.boneIndices[v * 4 + k]]]?.name ?? '', f = s.boneWeights[v * 4 + k]; if (/toe|foot|leg/i.test(n)) w += f; if (/thigh/i.test(n)) h += f } if (w + h < 0.3) continue; s.colors![v * 4 + 2] = 1 - Math.min(1, w); s.colors![v * 4 + 3] = Math.min(1, d[vo[m][v]] / H) } })
}

// Mesures faites une fois sur le modèle : épaisseur sous la peau, couleur de la peau et des pattes.
import type { Model } from '../../../../../shared/n3ds/types'
import type { Images } from './types'

/** épaisseur du corps sous chaque sommet (rayon vers l'intérieur), rangée dans la 4e case de la tangente */
export function epaisseur(model: Model, hauteur: number): number {
  const t0 = performance.now()
  const subs = model.meshes.flatMap((m) => m.subMeshes)
  const tris: number[] = []
  for (const s of subs) for (let i = 0; i < s.indices.length; i += 3) for (let k = 0; k < 3; k++) { const v = s.indices[i + k] * 3; tris.push(s.positions[v], s.positions[v + 1], s.positions[v + 2]) }
  // grille : on ne cherche qu'à moins de 5 % de la hauteur
  const max = hauteur * 0.05, cell = max
  const grid = new Map<string, number[]>()
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`
  for (let t = 0; t < tris.length; t += 9) {
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(tris[t + k], tris[t + 3 + k], tris[t + 6 + k]) / cell))
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(tris[t + k], tris[t + 3 + k], tris[t + 6 + k]) / cell))
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); const l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]) }
  }
  for (const s of subs) {
    const n = s.vertexCount
    const tan = new Float32Array(n * 4)
    for (let v = 0; v < n; v++) {
      if (s.tangents) for (let k = 0; k < 3; k++) tan[v * 4 + k] = s.tangents[v * 4 + k]
      tan[v * 4 + 3] = 1
      if (!s.normals) continue
      const p = [0, 1, 2].map((k) => s.positions[v * 3 + k]), d = [0, 1, 2].map((k) => -s.normals![v * 3 + k])
      const len = Math.hypot(...d) || 1
      for (let k = 0; k < 3; k++) d[k] /= len
      let best = max
      const seen = new Set<number>()
      for (const f of [0, 0.5, 1]) for (const t of grid.get(key(...([0, 1, 2].map((k) => Math.floor((p[k] + d[k] * max * f) / cell)) as [number, number, number]))) ?? []) {
        if (seen.has(t)) continue
        seen.add(t)
        const e1 = [0, 1, 2].map((k) => tris[t + 3 + k] - tris[t + k]), e2 = [0, 1, 2].map((k) => tris[t + 6 + k] - tris[t + k])
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]
        const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]
        if (Math.abs(a) < 1e-9) continue
        const q = [0, 1, 2].map((k) => p[k] - tris[t + k])
        const u = (q[0] * h[0] + q[1] * h[1] + q[2] * h[2]) / a
        if (u < 0 || u > 1) continue
        const c = [q[1] * e1[2] - q[2] * e1[1], q[2] * e1[0] - q[0] * e1[2], q[0] * e1[1] - q[1] * e1[0]]
        const w = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / a
        if (w < 0 || u + w > 1) continue
        const r = (e2[0] * c[0] + e2[1] * c[1] + e2[2] * c[2]) / a
        if (r > hauteur * 0.0005 && r < best) best = r
      }
      tan[v * 4 + 3] = best / max
    }
    s.tangents = tan
    const fin = s.bones.map((b: number) => (/head|jaw|eye|ear|nose|mouth|hand|finger|foot|toe|thumb/i.test(model.bones[b].name) ? 1 : 0))
    const col = s.colors ? s.colors.slice() : new Float32Array(n * 4).fill(1)
    for (let v = 0; v < n; v++) { let w = 0; for (let k = 0; k < 4; k++) w += s.boneWeights[v * 4 + k] * (fin[s.boneIndices[v * 4 + k]] ?? 0); col[v * 4] = 1 - w; let g = 0; for (let k = 0; k < 4; k++) if (/hair|crest|mane/i.test(model.bones[s.bones[s.boneIndices[v * 4 + k]]]?.name ?? '')) g += s.boneWeights[v * 4 + k]; col[v * 4 + 1] = 1 - g }
    s.colors = col
  }
  return performance.now() - t0
}

/** couleurs repères : la couleur la plus répandue des textures du corps = la peau */
export function peau(textures: Images): number[] {
  const c = new Map<number, number>()
  for (const t of Object.values(textures)) if (/Body.*1\.tga$/i.test(t.name)) for (let i = 0; i < t.rgba.length; i += 4) {
    if (t.rgba[i] + t.rgba[i + 1] + t.rgba[i + 2] < 60) continue
    const k = ((t.rgba[i] >> 3) << 10) | ((t.rgba[i + 1] >> 3) << 5) | (t.rgba[i + 2] >> 3)
    c.set(k, (c.get(k) ?? 0) + 1)
  }
  const k = [...c].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0
  return [(k >> 10) / 31, ((k >> 5) & 31) / 31, (k & 31) / 31]
}

/** couleur des pattes, lue sous les sommets portés par les orteils (le bec a d'ordinaire la même) */
export function nu(model: Model, textures: Images): number[] {
  const c = new Map<number, number>(), hors = new Map<number, number>()
  let nh = 0
  for (const me of model.meshes) for (const s of me.subMeshes) {
    const u = model.materials.find((m) => m.name === s.material)?.textures[0], t = u && textures[u.texture]
    if (!t || !s.uvs[0]) continue
    for (let v = 0; v < s.vertexCount; v++) {
      const pied = /toe|foot/i.test(model.bones[s.bones[s.boneIndices[v * 4]]]?.name ?? '')
      const w = (x: number, m: number): number => (m === 3 ? 1 - Math.abs((((x % 2) + 2) % 2) - 1) : ((x % 1) + 1) % 1)
      const x = Math.min(t.width - 1, Math.floor(w(s.uvs[0][v * 2] * u.scale[0] - u.translation[0] * u.scale[0], u.wrapU) * t.width)), y = Math.min(t.height - 1, Math.floor(w(s.uvs[0][v * 2 + 1] * u.scale[1], u.wrapV) * t.height)), i = (y * t.width + x) * 4
      const k = ((t.rgba[i] >> 4) << 8) | ((t.rgba[i + 1] >> 4) << 4) | (t.rgba[i + 2] >> 4)
      if (pied) c.set(k, (c.get(k) ?? 0) + 1)
      else if (/leg|thigh|spine|waist|hips|wing|arm/i.test(model.bones[s.bones[s.boneIndices[v * 4]]]?.name ?? '')) { hors.set(k, (hors.get(k) ?? 0) + 1); nh++ }
    }
  }
  // une couleur de pattes qui couvre aussi le corps n'est pas de la peau nue
  const coul = (k: number): number[] => { const q = [(k >> 8) & 15, (k >> 4) & 15, k & 15], l = Math.max(q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11, 1); return q.map((x) => x / l) }
  const part = (k: number): number => { const a = coul(k); let n = 0; for (const [j, m] of hors) { const b = coul(j); if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.25) n += m } return n / Math.max(nh, 1) }
  const tri = [...c].filter((x) => x[0] > 0x222).sort((a, b) => b[1] - a[1])
  const k = (tri.find((x, i) => part(x[0]) < (i ? 0.25 : 0.7)) ?? [0x1f1])[0]
  return [((k >> 8) & 15) / 15, ((k >> 4) & 15) / 15, (k & 15) / 15]
}

import { BECS, masquePeau, typeMatiere } from './zones'
// Maquette : vraies petites plumes en 3D plantées sur le corps (une fois, au chargement).
import { smoothPart } from '../../monData'
import type { Animator } from '../../animator'
import type { SmoothPart } from '../../subdivide'
import type { Material, SubMesh } from '../../../../../shared/n3ds/types'
import type { Images, Subject } from './types'
type V = number[]
/** point semé sur la peau */
interface Pt { i?: number; t: number[]; oeil: boolean; l: number; noir: boolean; m: number; p: V; q: string; ns: V; rc: string; n: V; uv: number[]; s: V; nue: boolean; g: string; b: number[][]; dd: number; m0?: number; b0?: number[][]; c?: boolean }
/** un morceau du corps qui porte des plumes */
interface Part { p: FeatherPiece; s: SmoothPart; nom: string }
export interface FeatherPiece { sub: SubMesh; material: { lit: boolean; pass: string } }
export interface FeatherInput { assets: Subject; bounds: { height: number }; pieces: FeatherPiece[]; smoothed?: { solid?: { parts: SmoothPart[] } }; animator: Animator }

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const ec = (a: V, b: V): number => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z }
/** part de la plume qui peut dépasser dans le vide */
const VIDE: Record<string, number> = { crete: 0.1, tete: 0.18, corps: 0.2, aile: 0.18, remige: 0.2, queue: 0.25, patte: 0.36 }
/** pente commune (hauteur gagnée par longueur) et inclinaison en travers */
const PENTE = 0.10, ETAGE = 0.0020
class Grille { m = new Map<number, number[]>(); constructor(public c: number) {}
  k(x: number, y: number, z: number): number { return (x + 512) * 1048576 + (y + 512) * 1024 + z + 512 }
  met(p: V, i: number): void { const k = this.k(Math.floor(p[0] / this.c), Math.floor(p[1] / this.c), Math.floor(p[2] / this.c)), l = this.m.get(k); if (l) l.push(i); else this.m.set(k, [i]) }
  /** rayon d'au plus une demi-case */
  pres8(p: V, f: (i: number) => void): void { const x = Math.floor(p[0] / this.c - 0.5), y = Math.floor(p[1] / this.c - 0.5), z = Math.floor(p[2] / this.c - 0.5); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) { const l = this.m.get(this.k(x + i, y + j, z + k)); if (l) for (let e = 0; e < l.length; e++) f(l[e]) } }
  pres(p: V, f: (i: number) => void): void { const x = Math.floor(p[0] / this.c), y = Math.floor(p[1] / this.c), z = Math.floor(p[2] / this.c); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const l = this.m.get(this.k(x + i, y + j, z + k)); if (l) for (const e of l) f(e) } } }

/** genre de plume selon l'os : longueur, demi-largeur (part de la taille), levée du bout */
const GENRES: Record<string, [number, number, number]> = { tete: [0.023, 0.0070, 0.0025], corps: [0.052, 0.0145, 0.005], aile: [0.070, 0.0165, 0.005], remige: [0.125, 0.0165, 0.004], queue: [0.125, 0.0175, 0.004], crete: [0.085, 0.0070, 0.002], patte: [0.034, 0.0105, 0.004] }
let espece = 0
const genre = (os: string): string => (espece === 178 && /^feeler/i.test(os) ? 'tete' : /hair|crest|mane/i.test(os) ? 'crete' : /tail/i.test(os) ? 'queue' : /hand|feeler|finger|wing/i.test(os) ? 'remige' : /forearm/i.test(os) ? 'aile' : /head|jaw|neck|eye/i.test(os) ? 'tete' : /thigh|leg/i.test(os) ? 'patte' : 'corps')

export function planter(mon: FeatherInput, textures: Images, nu: number[]) {
  const t0 = performance.now(), model = mon.assets.model, H = mon.bounds.height
  let g = 7; const al = (): number => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296 }
  const solides = mon.pieces.filter((p) => p.material.lit), parts = solides.map((p, i) => mon.smoothed?.solid?.parts?.[i] ?? smoothPart(p.sub))
  const garde = solides.map((p, i) => ({ p, s: parts[i], nom: p.sub.material as string })).filter((x) => x.p.material.pass === 'opaque')
  // un seul maillage soudé
  const pos: V[] = [], soude = new Map<string, number>(), vo: number[][] = [], voisins: Set<number>[] = []
  for (const x of garde) { const n = x.s.positions.length / 3, id: number[] = []; for (let v = 0; v < n; v++) { const p = [x.s.positions[v * 3], x.s.positions[v * 3 + 1], x.s.positions[v * 3 + 2]], k = p.map((c) => Math.round((c / H) * 2500)).join(); let i = soude.get(k); if (i === undefined) { i = pos.length; soude.set(k, i); pos.push(p); voisins.push(new Set()) } id.push(i) } vo.push(id)
    for (let t = 0; t < x.s.indices.length; t += 3) { const a = id[x.s.indices[t]], b = id[x.s.indices[t + 1]], c = id[x.s.indices[t + 2]]; voisins[a].add(b).add(c); voisins[b].add(a).add(c); voisins[c].add(a).add(b) } }
  const lire = (x: Part): ((u: number, v: number) => V) => { const m = model.materials.find((q) => q.name === x.nom), u = m?.textures[0], t = u && textures[u!.texture]; const w = (c: number, k: number): number => (k === 3 ? 1 - Math.abs((((c % 2) + 2) % 2) - 1) : ((c % 1) + 1) % 1)
    return (a, b) => { if (!t) return [0.5, 0.5, 0.5]; const X = Math.min(t.width - 1, Math.floor(w((a - u!.translation[0]) * u!.scale[0], u!.wrapU) * t.width)), Y = Math.min(t.height - 1, Math.floor(w(b * u!.scale[1], u!.wrapV) * t.height)), i = (Y * t.width + X) * 4; return [t.rgba[i] / 255, t.rgba[i + 1] / 255, t.rgba[i + 2] / 255] } }
  const mq = new Map<string, any>(), pale = new Map<string, boolean>()
  const patchPale = (x: Part): boolean => { const u = model.materials.find((q) => q.name === x.nom)?.textures[0], t = u && textures[u!.texture]; if (!t?.rgba) return false; if (!pale.has(u!.texture)) { surPeau(x, [0, 0]); const m = mq.get(u!.texture); let a = 0, b = 0; for (let i = 0; i < t.width * t.height; i++) if (m[i * 2]) { a++; const c = [0, 1, 2].map((k) => t.rgba[i * 4 + k] / 255); if (Math.max(...c) - Math.min(...c) < 0.14 && c[1] > 0.6) b++ } pale.set(u!.texture, b > a * 0.5) } return pale.get(u!.texture)! }
  const surPeau = (x: Part, uv: number[]): boolean => {
    const u = model.materials.find((q) => q.name === x.nom)?.textures[0], t = u && textures[u!.texture]; if (!t?.rgba) return true
    if (!mq.has(u!.texture)) mq.set(u!.texture, masquePeau(t, mon.assets.__peau ?? [1, 0.6, 0.3]))
    const w = (c: number, k: number): number => (k === 3 ? 1 - Math.abs((((c % 2) + 2) % 2) - 1) : ((c % 1) + 1) % 1)
    return mq.get(u!.texture)[(Math.min(t.height - 1, Math.floor(w(uv[1] * u!.scale[1], u!.wrapV) * t.height)) * t.width + Math.min(t.width - 1, Math.floor(w((uv[0] - u!.translation[0]) * u!.scale[0], u!.wrapU) * t.width))) * 2] > 0
  }
  const lum = (c: V): number => dot(c, [0.3, 0.59, 0.11]), ln = Math.max(lum(nu), 0.05)
  const peauNue = (c: V): boolean => { const l = Math.max(lum(c), 0.05); return Math.hypot(...[0, 1, 2].map((k) => c[k] / l - nu[k] / ln)) < 0.25 || (c[2] > c[1] * 1.05 && c[0] > c[1] * 1.15) }
  const osDe = (x: Part, v: number): string => { let b = 0, m = -1; for (let k = 0; k < 4; k++) if (x.s.boneWeights[v * 4 + k] > m) { m = x.s.boneWeights[v * 4 + k]; b = x.s.boneIndices[v * 4 + k] } return model.bones[x.p.sub.bones[b]]?.name ?? '' }
  // corps de la même couleur que les pattes : la couleur ne suffit plus, la peau nue se lit alors sur l'os
  let vaste = false
  { let a = 0, b = 0; garde.forEach((x) => { const c = lire(x); for (let v = 0; v < x.s.positions.length / 3; v++) if (/spine|waist|hips|wing|arm|thigh/i.test(osDe(x, v))) { b++; if (peauNue(c(x.s.uv![v * 2], x.s.uv![v * 2 + 1]))) a++ } }); vaste = a > b * 0.25 }
  espece = mon.assets.__num ?? 0
  const jaune = mon.assets.__num === 177 || mon.assets.__num === 178
  const nueA = (c: V, os: string): boolean => (jaune && /^(head|feeler|jaw)/i.test(os) && c[0] > c[1] * 1.04 && c[2] < c[1] * 0.75) || ((espece !== 276 && espece !== 277) || /toe|foot|leg/i.test(os)) && peauNue(c) && (!vaste || /toe|foot|leg|beak|jaw/i.test(os) || (/head/i.test(os) && lum(c) > ln * 0.6))
  // distance au bec, en marchant sur la peau : les plumes partent de là
  const d = new Float64Array(pos.length).fill(Infinity), tas: [number, number][] = []
  const pousse = (k: number, i: number): void => { let n = tas.push([k, i]) - 1; while (n) { const q = (n - 1) >> 1; if (tas[q][0] <= tas[n][0]) break; [tas[q], tas[n]] = [tas[n], tas[q]]; n = q } }
  const tire = (): [number, number] => { const r = tas[0], f = tas.pop()!; if (tas.length) { tas[0] = f; let n = 0; for (;;) { let m = n; for (const c of [n * 2 + 1, n * 2 + 2]) if (c < tas.length && tas[c][0] < tas[m][0]) m = c; if (m === n) break; [tas[m], tas[n]] = [tas[n], tas[m]]; n = m } } return r }
  const court = (): void => { while (tas.length) { const [k, i] = tire(); if (k > d[i]) continue; for (const j of voisins[i]) { const q = k + Math.hypot(...sub(pos[i], pos[j])); if (q < d[j]) { d[j] = q; pousse(q, j) } } } }
  let bec: number[] = []
  garde.forEach((x, i) => { const c = lire(x); vo[i].forEach((w, v) => { if ((jaune ? /head|feeler/i : /head|jaw|beak/i).test(osDe(x, v)) && nueA(c(x.s.uv![v * 2], x.s.uv![v * 2 + 1]), osDe(x, v))) bec.push(w) }) })
  if (!bec.length) { let m = -Infinity, q = 0; garde.forEach((x, i) => vo[i].forEach((w, v) => { if (/head/i.test(osDe(x, v)) && pos[w][2] > m) { m = pos[w][2]; q = w } })); bec = [q] }
  // axe du bec : du milieu de son contour jusqu'au point le plus éloigné vers l'avant
  const enBec = new Set(bec), bord = [...enBec].filter((i) => [...voisins[i]].some((j: number) => !enBec.has(j))), pb = bord.length && espece !== 177 ? bord : espece === 177 ? [...enBec].sort((a, b) => pos[a][2] - pos[b][2]).slice(0, Math.ceil(enBec.size * 0.25)) : bec, becB = pb.reduce((q, i) => add(q, pos[i]), [0, 0, 0] as V).map((e) => e / pb.length), becP = [...enBec].reduce((m, i) => (pos[i][2] > becB[2] && ec(pos[i], becB) > ec(m, becB) ? pos[i] : m), add(becB, [0, 0, H * 0.001]))
  for (const i of bec) { d[i] = 0; pousse(0, i) }
  court()
  for (let tour = 0; tour < 40; tour++) { let m = Infinity, a = -1, b = -1; const loin: number[] = [], ok: number[] = []; for (let i = 0; i < pos.length; i++) (d[i] === Infinity ? loin : ok).push(i); if (!loin.length) break; const pl = Math.max(1, Math.floor(loin.length / 300)), po = Math.max(1, Math.floor(ok.length / 1500)); for (let i = 0; i < loin.length; i += pl) for (let j = 0; j < ok.length; j += po) { const q = sub(pos[loin[i]], pos[ok[j]]), e = dot(q, q); if (e < m) { m = e; a = loin[i]; b = ok[j] } } d[a] = d[b] + Math.sqrt(m); pousse(d[a], a); court() }
  let sens: V[] = pos.map((p, i) => { let s = [0, 0, 0]; for (const j of voisins[i]) { const e = sub(pos[j], p), l = dot(e, e) || 1; s = add(s, e, (d[j] - d[i]) / l) } return norm(s) })
  for (let k = 0; k < 16; k++) sens = sens.map((s, i) => { let q = s; for (const j of voisins[i]) q = add(q, sens[j]); return norm(q) })
  const cen = new Map<number, [V, number]>()
  garde.forEach((x, i) => vo[i].forEach((w, v) => { let b = 0, m = -1; for (let k = 0; k < 4; k++) if (x.s.boneWeights[v * 4 + k] > m) { m = x.s.boneWeights[v * 4 + k]; b = x.p.sub.bones[x.s.boneIndices[v * 4 + k]] } const c = cen.get(b) ?? [[0, 0, 0], 0]; cen.set(b, [add(c[0], pos[w]), c[1] + 1]) }))
  const milieu = (b: number): V | null => { const c = cen.get(b); return c ? c[0].map((e) => e / c[1]) : null }
  const chaine = new Map<number, V>()
  model.bones.forEach((b, i) => { if (!/hair|crest|mane|tail/i.test(b.name)) return; const a = milieu(i), racine = b.name.replace(/\d+$/, ''), num = +(b.name.match(/\d+$/)?.[0] ?? 0), f = (n: number): V | null => { const j = model.bones.findIndex((q) => q.name === racine + n); return j < 0 ? null : milieu(j) }, s = f(num + 1), p = f(num - 1); if (a && (s || p)) chaine.set(i, norm(sub(s ?? a, s ? (p ?? a) : p!))) })
  const T: number[] = [performance.now() - t0]
  // semis serré de points sur la peau
  const N = 45000, pts: Pt[] = [], obst: V[] = [], obn: V[] = []
  const aires = garde.map((x) => { const a: number[] = []; let s = 0; const P = x.s.positions, I = x.s.indices; for (let t = 0; t < I.length; t += 3) { const q = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]); const c = cross(sub(q[1], q[0]), sub(q[2], q[0])); s += Math.hypot(...c); a.push(s) } return a })
  // bec et morceaux d'une autre matière que les plumes : rien n'y est planté
  const lisses = new Set<string>(garde.map((x) => x.nom).filter((n: string) => BECS[mon.assets.__num ?? 0]?.test(n) || (/^Body/.test(n) && typeMatiere(mon.assets, n) !== 'plumes')))
  const tot = aires.reduce((s: number, a: number[]) => s + (a[a.length - 1] ?? 0), 0)
  garde.forEach((x, m) => {
    const A = aires[m], S = x.s, I = S.indices, c = lire(x), oeil = /eye|iris/i.test(x.nom) && !/^body/i.test(x.nom), n = Math.round((N * (A[A.length - 1] ?? 0)) / tot)
    for (let i = 0; i < n; i++) {
      const r = ((i + al()) / n) * A[A.length - 1]; let lo = 0, hi = A.length - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (A[q] < r) lo = q + 1; else hi = q }
      let a = al(), b = al(); if (a + b > 1) { a = 1 - a; b = 1 - b } const w = [1 - a - b, a, b], v = [I[lo * 3], I[lo * 3 + 1], I[lo * 3 + 2]]
      const F = (e: number): V => [S.positions[v[e] * 3], S.positions[v[e] * 3 + 1], S.positions[v[e] * 3 + 2]], fg = norm(cross(sub(F(1), F(0)), sub(F(2), F(0))))
      const mix = (T: ArrayLike<number>, k: number): V => Array.from({ length: k }, (_, e) => w[0] * T[v[0] * k + e] + w[1] * T[v[1] * k + e] + w[2] * T[v[2] * k + e])
      const p = mix(S.positions, 3), uv = mix(S.uv!, 2), nn = norm(mix(S.normals!, 3)), pr = w.indexOf(Math.max(...w)), os = osDe(x, v[pr]), coul = c(uv[0], uv[1]), nue = lisses.has(x.nom) || (mon.assets.__num === 83 && /^feelerB/i.test(os)) ? true : /close/i.test(x.nom) && (lum(coul) < 0.3 || Math.max(...coul) - Math.min(...coul) < 0.15) ? true : oeil ? /iris/i.test(x.nom) || !surPeau(x, uv) || (Math.max(...coul) - Math.min(...coul) < 0.14 && !patchPale(x)) || lum(coul) < 0.45 || nueA(coul, os) : /toe|foot|beak/i.test(os) || nueA(coul, os)
      if (nue && !/toe|foot/i.test(os)) { obst.push(p); obn.push(nn) }
      const s = [0, 1, 2].reduce((q, k) => add(q, sens[vo[m][v[k]]], w[k]), [0, 0, 0] as V)
      let sv = s; { let f = 0, z: V = [0, 0, 0]; for (let e = 0; e < 4; e++) { const o = chaine.get(x.p.sub.bones[S.boneIndices[v[pr] * 4 + e]]), wt = S.boneWeights[v[pr] * 4 + e]; if (o && wt > 0) { z = add(z, o, wt); f += wt } } if (f > 0.3) sv = norm(z); else if (genre(os) === 'tete') sv = norm(add(s, [0, -0.3, -1], 0.9)) }
      const poids = new Map<number, number>(); for (let k = 0; k < 3; k++) for (let e = 0; e < 4; e++) { const f = w[k] * S.boneWeights[v[k] * 4 + e]; if (f > 0) { const o = S.boneIndices[v[k] * 4 + e]; poids.set(o, (poids.get(o) ?? 0) + f) } }
      const t = [0, 0]; if (genre(os) === 'crete') { t[0] = GENRES.crete[0]; t[1] = GENRES.crete[1] } else { let f = 0; for (const [o, wt] of poids) { const y = genre(model.bones[x.p.sub.bones[o]]?.name ?? ''); if (y === 'crete') continue; f += wt; t[0] += GENRES[y][0] * wt; t[1] += GENRES[y][1] * wt } if (f < 0.01) { t[0] = GENRES.tete[0]; t[1] = GENRES.tete[1]; f = 1 } t[0] /= f; t[1] /= f }
      pts.push({ t, oeil, l: lum(coul), noir: lum(coul) < 0.3, m, p, q: coul.map((e) => Math.round(e * 7)).join(), ns: nn, rc: os.replace(/\d+$/, ''), n: dot(fg, nn) < 0 ? fg.map((e) => -e) : fg, uv, s: sv, nue, g: genre(os), b: [...poids].sort((e, f) => f[1] - e[1]).slice(0, 4), dd: d[vo[m][v[pr]]] })
    }
  })
  // petit masque noir du visage : lisse, comme celui dessiné autour de l'œil (sauf tête toute noire)
  const tetes = pts.filter((q) => q.g === 'tete'); if (tetes.filter((q) => q.noir).length < tetes.length * 0.3) for (const q of tetes) if (q.noir && espece !== 276 && espece !== 277) q.nue = true
  T.push(performance.now() - t0)
  const G = new Grille(H * 0.022), O = new Grille(H * 0.02), R = new Grille(H * 0.05), S2 = new Grille(H * 0.026), RR = (H * 0.013) ** 2
  pts.forEach((q, i) => { q.i = i; S2.met(q.p, i) })
  pts.forEach((q, i) => G.met(q.p, i)); obst.forEach((p, i) => O.met(p, i))
  // peau cachée sous une autre pièce du corps : pas de plume
  const cache = pts.map((q) => { let c = false; S2.pres8(q.p, (j) => { const e = pts[j]; if (c || e.m === q.m) return; const f = sub(e.p, q.p), h = dot(f, q.n); if (h > H * 0.002 && h < H * 0.010 && dot(e.n, q.n) > 0.3 && dot(f, f) - h * h < (H * 0.006) ** 2) c = true }); return c })
  for (const q of pts) { q.m0! = q.m; q.b0! = q.b }
  // tranche d'une partie mince (bord d'aile) : la peau y regarde de côté, entre dessus et dessous
  const mur = pts.map((q) => { let a = 0, b = 0; S2.pres8(q.p, (j) => { const e = pts[j]; if (ec(e.p, q.p) > RR) return; b++; if (Math.abs(dot(e.n, q.n)) > 0.75) a++ }); return b > 4 && a < b * 0.5 })
  // longues plumes : le plat de l'aile est la direction la plus répandue autour de chaque os
  const PLAT = new Set(pts.map((q) => q.g).filter((g) => !/tete|crete|corps|patte/.test(g))), cel = H * 0.03, plats = new Map<string, number[]>(), cle = (p: V, a = 0, b = 0, c = 0): string => (Math.floor(p[0] / cel) + a) + ',' + (Math.floor(p[1] / cel) + b) + ',' + (Math.floor(p[2] / cel) + c)
  for (const q of pts) if (PLAT.has(q.g)) { const k = cle(q.p), M = plats.get(k) ?? [0, 0, 0, 0, 0, 0], [x, y, z] = q.n; [x * x, y * y, z * z, x * y, x * z, y * z].forEach((e, j) => { M[j] += e }); plats.set(k, M) }
  // sens moyen des plumes autour : une tranche regarde vers l'aval, le bord d'attaque arrondi vers l'amont ou le côté
  const flux = new Map<string, V>(), fluxS = new Map<string, V>(); for (const q of pts) if (PLAT.has(q.g)) { const k = cle(q.p); flux.set(k, add(flux.get(k) ?? [0, 0, 0], q.s)) }
  const aval = (q: any): boolean => { const k = cle(q.p); let v = fluxS.get(k); if (!v) { v = [0, 0, 0]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const e = flux.get(cle(q.p, a, b, c)); if (e) v = add(v, e) } v = norm(v); fluxS.set(k, v) } return dot(q.n, v) > 0.15 }
  const axes = new Map<string, V>()
  const axe = (p: V): V => { const k = cle(p); let v = axes.get(k); if (v) return v; const M = [0, 0, 0, 0, 0, 0]; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) plats.get(cle(p, a, b, c))?.forEach((e, j) => { M[j] += e }); v = norm([0.3, 1, 0.2]); for (let t = 0; t < 30; t++) v = norm([M[0] * v[0] + M[3] * v[1] + M[4] * v[2], M[3] * v[0] + M[1] * v[1] + M[5] * v[2], M[4] * v[0] + M[5] * v[1] + M[2] * v[2]]); axes.set(k, v); return v }
  pts.forEach((q, i) => { if (!PLAT.has(q.g)) return; const v = axe(q.p); const bas = Math.abs(dot(q.n, v)) < 0.8; mur[i] = (bas || mur[i]) && aval(q); if (bas) return; if (dot(q.ns, v) * dot(q.n, v) < 0.6 * Math.abs(dot(q.n, v))) q.ns = norm(add(q.ns, v, Math.sign(dot(q.n, v)) * 1.5)) })
  // joue portée par l'image de l'œil (qui glisse avec l'expression) : couleur prise sur la peau voisine
  pts.forEach((q, i) => { q.c = cache[i] })
  const becJ = pts.filter((q, i) => i % 3 === 0 && q.nue && q.g === 'tete' && !q.oeil && +q.q.split(',')[0] > +q.q.split(',')[2] + 1)
  const joues = pts.filter((q) => q.g === 'tete' && !q.oeil && !q.nue && q.l > 0.45 && (!jaune || +q.q.split(',')[1] > +q.q.split(',')[0]))
  { const l = joues.filter((q) => !becJ.some((e) => ec(e.p, q.p) < (H * 0.04) ** 2)); if (l.length > joues.length * 0.3) joues.splice(0, joues.length, ...l) }
  for (const q of pts) { if (!q.oeil || q.nue) continue; let m = Infinity, z: any = null; for (const e of joues) { const h = ec(e.p, q.p); if (h < m) { m = h; z = e } }
    const os = z && garde[z.m].p.sub.bones as number[], b = z ? q.b.map((e: V) => [os.indexOf(garde[q.m].p.sub.bones[e[0]]), e[1]]) : []
    if (!z || m > (H * 0.12) ** 2) { q.nue = true; continue } q.m = z.m; q.uv = z.uv; q.q = z.q; q.b = b.some((e: V) => e[0] < 0) ? z.b : b }
  for (let tour = 0; tour < 2; tour++) { const c = new Map<number, number[]>(), I = (q: any): number[] => q.p.map((v: number) => Math.floor(v / (H * 0.03))); for (const q of pts) { if (q.g === 'crete') continue; const [x, y, z] = I(q), k = G.k(x, y, z), v = c.get(k) ?? [0, 0, 0]; v[0] += q.t[0]; v[1] += q.t[1]; v[2]++; c.set(k, v) }
    for (const q of pts) { if (q.g === 'crete') continue; const [x, y, z] = I(q); let a = 0, b = 0, n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) { const v = c.get(G.k(x + i, y + j, z + l)); if (v) { a += v[0]; b += v[1]; n += v[2] } } q.t = [a / n, b / n] } }
  const rangs = [0, 0.2, 0.45, 0.65, 0.8, 0.91, 0.975, 1], prof = (t: number): number => (t < 0.55 ? 0.35 + 0.65 * Math.sin((Math.min(t / 0.5, 1) * Math.PI) / 2) : Math.sqrt(Math.max(0.012, 1 - ((t - 0.55) / 0.45) ** 2)))
  /** peau lissée près d'un point : moyenne des points voisins du même côté */
  const peau = (p: V, n: V, q: any): any => {
    let W = 0, m = Infinity, z: any = null; const P = [0, 0, 0], Q = [0, 0, 0], K = [0, 0, 0], D = [0, 0, 0]
    S2.pres8(p, (j) => { const e = pts[j], h = ec(e.p, p); if (h > RR || mur[j] || dot(e.n, n) < 0.3 || (e.m !== q.m && (cache[j] || q.c)) || ((e.g === 'crete' || q.g === 'crete') && e.rc !== q.rc)) return
      if (h < m) { m = h; z = e } const w = (1 - h / RR) ** 2; W += w; for (let k = 0; k < 3; k++) { P[k] += e.p[k] * w; Q[k] += e.n[k] * w; K[k] += e.ns[k] * w; D[k] += e.s[k] * w } })
    if (!z) return null
    const nn = norm(Q), c = P.map((e) => e / W); return { p: add(p, nn, -dot(sub(p, c), nn)), n: nn, ns: norm(K), s: norm(add(D, nn, -dot(D, nn))), z }
  }
  const poses: Float32Array[] = [], f0 = mon.animator.frame; for (const f of [0, 10, 24]) { mon.animator.seek(f); poses.push(mon.animator.skin.slice()) } mon.animator.seek(f0)
  const pose = (A: any, os: number[], S: Float32Array): V => { const p = A.c[1], r = [0, 0, 0]; let t = 0; for (const [e, w] of A.b) { const b = os[e] * 12; t += w; for (let k = 0; k < 3; k++) r[k] += w * (S[b + k * 4] * p[0] + S[b + k * 4 + 1] * p[1] + S[b + k * 4 + 2] * p[2] + S[b + k * 4 + 3]) } return r.map((x) => x / t) }
  // corps posé : sert à repérer les plumes prises dans un pli
  const tourne = (b: any[], os: number[], S: Float32Array, v: V, w0: number): V => { const r = [0, 0, 0]; let t = 0; for (const [e, w] of b) { const o = os[e] * 12; t += w; for (let k = 0; k < 3; k++) r[k] += w * (S[o + k * 4] * v[0] + S[o + k * 4 + 1] * v[1] + S[o + k * 4 + 2] * v[2] + S[o + k * 4 + 3] * w0) } return r.map((x) => x / (t || 1)) }
  const corps = poses.map((S) => { const g = new Grille(H * 0.022), l: any[] = []; for (let i = 0; i < pts.length; i += 2) { const q = pts[i]; if (!q.b.length) continue; const os = garde[q.m0!].p.sub.bones, p = tourne(q.b0!, os, S, q.p, 1); g.met(p, l.length); l.push({ m: q.m0!, p, n: norm(tourne(q.b0!, os, S, q.n, 0)), o: q.p }) } return { g, l } })
  const pli = (x: V, q: any, c: any): boolean => { let r = false; c.g.pres(x, (j: number) => { if (r) return; const e = c.l[j]; if (ec(e.o, q.p) < (H * 0.12) ** 2) return; const f = sub(x, e.p), h = dot(f, e.n); if (h < -H * 0.0005 && h > -H * 0.02 && dot(f, f) - h * h < (H * 0.012) ** 2) r = true }); return r }
  /** racine sous une autre couche du corps, au repos comme posée */
  const dessous = (q: any): boolean => poses.every((S, i) => { const os = garde[q.m0!].p.sub.bones, p = tourne(q.b0!, os, S, q.p, 1), n = norm(tourne(q.b0!, os, S, q.n, 0)); let r = false; corps[i].g.pres(p, (j: number) => { const e = corps[i].l[j]; if (r || e.m === q.m0! || dot(e.n, n) < 0.3) return; const f = sub(e.p, p), h = dot(f, n); if (h > 0 && h < H * 0.022 && dot(f, f) - h * h < (H * 0.009) ** 2) r = true }); return r })
  const refus = new Grille(H * 0.01), non: V[] = [], rejet = (p: V): void => { refus.met(p, non.length); non.push(p) }
  T.push(performance.now() - t0)
  const lots = garde.map(() => ({ P: [] as number[], N: [] as number[], T: [] as number[], U: [] as number[], C: [] as number[], B: [] as number[], W: [] as number[], I: [] as number[] }))
  const ordre = pts.map((_, i) => i); for (let i = ordre.length - 1; i > 0; i--) { const j = Math.floor(al() * (i + 1)); [ordre[i], ordre[j]] = [ordre[j], ordre[i]] }
  // aile : une couleur rare est un trait dessiné, pas une couleur de plume
  const teintes = new Map<string, number>(), nbg = new Map<string, number>(), loin = new Map<string, number>(); let tr0n = 0
  for (const q of pts) if (!q.nue && !mur[q.i!]) { const k = q.g + '|' + q.q; tr0n++; nbg.set(q.g, (nbg.get(q.g) ?? 0) + 1); teintes.set(k, (teintes.get(k) ?? 0) + 1) }
  const courant = (q: any): boolean => (!PLAT.has(q.g) && q.l > 0.42) || (teintes.get(q.g + '|' + q.q) ?? 0) > (nbg.get(q.g) ?? 0) * (PLAT.has(q.g) ? 0.06 : mon.assets.__num === 164 ? 0.015 : 0.1), CC = new Grille(H * 0.05)
  pts.forEach((q, i) => { if (!q.nue && !mur[i] && courant(q)) CC.met(q.p, i) })
  // de deux couleurs voisines, celle qui part le plus près du corps passe par-dessus l'autre
  { const som = new Map<string, V>(); for (const q of pts) if (q.g === 'remige' && !mur[q.i!] && courant(q)) { const e = som.get(q.q) ?? [0, 0]; e[0] += q.dd; e[1]++; som.set(q.q, e) } const l = [...som].map(([k, e]) => [k, e[0] / e[1]] as [string, number]).sort((a, b) => a[1] - b[1]); l.forEach(([k], r) => loin.set(k, l.length < 2 ? 0 : 1 - r / (l.length - 1))) }
  let nb = 0, plis = 0; const racines: any[] = []
  for (const i of ordre) {
    const q = pts[i]; if (q.nue || mur[i] || !q.b.length) continue
    const L = q.t[0] * H * (0.93 + 0.14 * al()), W = q.t[1] * H * (0.95 + 0.1 * al()), r = Math.max(Math.min(W * 0.72, L * 0.3), L * 0.155)
    let libre = true; R.pres(q.p, (j) => { const e = racines[j]; if (libre && dot(e.n, q.n) > 0.2 && ec(e.p, q.p) < Math.min(r, e.r) ** 2) libre = false }); if (!libre) continue
    refus.pres(q.p, (j) => { if (libre && ec(non[j], q.p) < r * r * 0.12) libre = false }); if (!libre) continue
    if (dessous(q)) { rejet(q.p); continue }
    // couleur la plus répandue autour : les traits dessinés ne font pas de plumes sombres
    const voix = new Map<string, number>(); let uv = q.uv; G.pres(q.p, (j) => { const e = pts[j]; if (e.m === q.m && !e.nue && !mur[j] && courant(e) && dot(e.n, q.n) > 0.2 && ec(e.p, q.p) < (H * (PLAT.has(q.g) ? 0.021 : 0.016)) ** 2) voix.set(e.q, (voix.get(e.q) ?? 0) + 1) })
    const gagne = [...voix].sort((e, f) => f[1] - e[1])[0]
    if (gagne && gagne[0] !== q.q) { let m = Infinity; G.pres(q.p, (j) => { const e = pts[j]; if (e.m !== q.m || e.q !== gagne[0]) return; const h = ec(e.p, q.p); if (h < m) { m = h; uv = e.uv } }) }
    if (!gagne && !courant(q)) { let m = Infinity; CC.pres(q.p, (j) => { const e = pts[j], h = ec(e.p, q.p); if (e.m === q.m && dot(e.n, q.n) > 0.2 && h < m) { m = h; uv = e.uv } }) }
    let lg = norm(add(q.s, q.n, -dot(q.s, q.n))); const a = (al() - 0.5) * 0.05, tr0 = cross(q.n, lg); lg = norm(add(lg, tr0, a))
    const lgR = lg
    // la plume suit la peau pas à pas, sur trois lignes (milieu et deux bords)
    let p = q.p, n = q.n, ns = q.ns, fin = 1, b = q.b, vide = 0
    const os = garde[q.m].p.sub.bones as number[], ligne: { c: V[]; n: V; ns: V; b: any[] }[] = []
    for (let k = 0; k < rangs.length; k++) {
      if (k) p = add(p, lg, (rangs[k] - rangs[k - 1]) * L)
      let z = peau(p, n, q)
      // pli de la peau : la plume s'arrête, elle ne passe pas sur l'autre face
      if (k && z && (dot(z.n, n) < 0.62 || dot(z.ns, ns) < 0.5)) { fin = rangs[k - 1]; break }
      if (z) { p = z.p; n = norm(add(z.n, n, 0.3)); ns = z.ns; lg = norm(add(lg, z.s, 0.3)); lg = norm(add(lg, n, -dot(lg, n)))
        const c = z.z.m === q.m ? z.z.b : z.z.b.map((e: V) => [os.indexOf(garde[z.z.m].p.sub.bones[e[0]]), e[1]]); if (c.length && c.every((e: V) => e[0] >= 0)) b = c
      } else if (k) { vide += rangs[k] - rangs[k - 1]; if (vide > VIDE[q.g]) { fin = rangs[k - 1]; break } }
      let bute = false; if (k) O.pres(p, (j) => { if (dot(obn[j], n) > 0 && ec(obst[j], p) < (W * (q.g === 'tete' ? 1.15 : 0.55)) ** 2) bute = true }); if (bute) { fin = rangs[k - 1]; break }
      const tr = cross(n, lg), w = W * prof(rangs[k]), cote = (u: number): V => { const e = add(p, tr, u * w); if (k === 0 || k > 5) return e; const f = peau(e, n, q); return f && dot(f.n, n) > 0.5 && ec(f.p, e) < w * w * 0.5 ? f.p : e }
      ligne.push({ c: [cote(-1), p, cote(1)], n, ns, b })
    }
    if (fin < 0.33 || ligne.length < 3) { rejet(q.p); continue }
    // étirée une fois posée (os trop différents d'un rang à l'autre) : on la retire
    if (poses.some((S) => { let a = 0, b = 0, der: V | null = null; ligne.forEach((A, k) => { const z = pose(A, os, S); if (der) { const l = Math.sqrt(ec(z, der)), l0 = Math.sqrt(ec(A.c[1], ligne[k - 1].c[1])); a += l; b += l0; if (l > l0 * 2.2 + H * 0.004) a += 1e9 } der = z }); return a > b * 1.5 || a < b * 0.45 })) { rejet(q.p); continue }
    if (poses.some((S, i) => ligne.some((A, k) => k > 0 && k % 2 === 1 && pli(pose(A, os, S), q, corps[i])))) { plis++; rejet(q.p); continue }
    // étage : assez loin de toutes les plumes qu'elle croise
    const dirR = lgR, voisines: number[] = []; R.pres(q.p, (j) => { const e = racines[j]; if (dot(e.n, q.n) < 0.3) return; const f = sub(e.p, q.p), s = dot(f, dirR); if (Math.abs(s) > Math.max(L, e.L)) return; const x = Math.sqrt(Math.max(0, dot(f, f) - s * s)); if (x > W + e.W) return; voisines.push(PENTE * s - e.e) })
    const sur = q.g === 'remige' || q.g === 'aile' ? (loin.get(gagne ? gagne[0] : q.q) ?? 0) * H * 0.0045 : 0; let etage = 0, mieux = -1; for (const c of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const pas = q.g === 'tete' ? ETAGE * 0.4 : ETAGE, x = c * pas * 0.5 * H; let m = pas * H; for (const v of voisines) m = Math.min(m, Math.abs(v + x + sur)); if (m > mieux * 1.02 + 1e-9) { mieux = m; etage = x + sur } }
    R.met(q.p, racines.length); racines.push({ p: q.p, n: q.n, r, L, W, d: dirR, e: etage }); nb++
    const o = lots[q.m], base = o.P.length / 3, id = al(), der = ligne.length - 1, larg = fin < 1 ? Math.sqrt(fin) : 1
    ligne.forEach((A, k) => {
      const v = fin < 1 ? rangs[k] / rangs[der] : rangs[k], re = fin < 1 ? (prof(v) / prof(rangs[k])) * larg : 1, sw = A.b.reduce((h: number, e: V) => h + e[1], 0)
      ;[-1, 0, 1].forEach((u, j) => {
        // même pente pour toutes : l'écart entre deux plumes reste le même d'un bout à l'autre
        const haut = PENTE * rangs[k] * L + etage - (q.g === 'tete' ? 0 : H * (k === 0 ? 0.004 : k === 1 ? 0.0018 : 0)) + (q.g === 'tete' ? H * 0.0016 : H * 0.0042), x = add(add(A.c[1], sub(A.c[j], A.c[1]), re), A.n, haut)
        o.P.push(...x); o.N.push(...A.ns); o.T.push(u, v, id, 1); o.U.push(...uv); o.C.push(q.g === 'tete' ? 0.4 : 1, q.g === 'crete' ? 0 : 1, L / W / 8, 1)
        for (let e = 0; e < 4; e++) { o.B.push(A.b[e]?.[0] ?? 0); o.W.push((A.b[e]?.[1] ?? 0) / sw) }
      })
    })
    for (let k = 0; k < der; k++) for (let u = 0; u < 2; u++) { const a0 = base + k * 3 + u; o.I.push(a0, a0 + 1, a0 + 3, a0 + 1, a0 + 4, a0 + 3) }
  }
  const cartes: any[] = []
  garde.forEach((x, m) => { const o = lots[m]; if (!o.I.length) return
    const s = { positions: new Float32Array(o.P), normals: new Float32Array(o.N), tangents: new Float32Array(o.T), colors: new Float32Array(o.C), uv: new Float32Array(o.U), boneIndices: new Uint8Array(o.B), boneWeights: new Float32Array(o.W), indices: new Uint32Array(o.I) }
    cartes.push([mon.pieces.indexOf(x.p), s]) })
  T.push(performance.now() - t0)
  const bz = bec.map((i) => pos[i][2] / H).sort((a, b) => a - b)
  return { becA: [...becB, ...sub(becP, becB).map((e) => (espece === 177 || espece === 333 ? e * 3 : e))].map((e) => e / H), cartes }
}

/** à refaire après chaque changement de textures : le moteur recrée ses pièces */

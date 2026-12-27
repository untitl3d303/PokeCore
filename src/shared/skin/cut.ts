// Un personnage en deux pièces : la tête entière (visage, cheveux longs, chapeau) et le corps. Trois vues : face, dos, gauche.
import { N4, hue, lum, sat } from '../avatarPixels'

export const HEAD = 1, BODY = 2, BOTH = 3
export interface Fig {
  w: number; h: number; pal: number[]
  px: Uint8Array[] // une image par vue, index de couleur, 0 = vide
  chin: number // ligne du menton : le visage au centre, les épaules autour
  side: number // menton de profil
  lean: number // colonnes dont la tête est en avant, de profil
  skin: Uint8Array[]
  part: Uint8Array[] // HEAD, BODY, BOTH (contour partagé)
  tone: Set<number> // couleurs de peau, ombres comprises
  hair: Set<number> // couleurs des cheveux
  flesh: Uint8Array[] // pixels de peau : visage, cou, mains, ombres comprises
  tint: Uint8Array[] // pixels de cheveux à recolorer
  sure: boolean // menton trouvé par sa forme
  odd?: boolean
  holes: number // pixels du corps cachés par les cheveux
}
const rgb = (c: number): [number, number, number] => [c >> 16, (c >> 8) & 255, c & 255]
export const same = (a: number, b: number): boolean => {
  const ga = sat(a) < 0.2, gb = sat(b) < 0.2
  if (ga && gb) return true
  if (ga !== gb) return Math.abs(sat(a) - sat(b)) < 0.14 && Math.abs(lum(a) - lum(b)) < 70
  const d = Math.abs(hue(a) - hue(b))
  return Math.min(d, 360 - d) < 26
}
/** Deux teintes voisines d'un même dégradé. */
export const ramp = (a: number, b: number): boolean => {
  const p = rgb(a), q = rgb(b), d = Math.abs(hue(a) - hue(b)), l = Math.abs(lum(a) - lum(b))
  const c = Math.hypot(p[0] - q[0] - (lum(a) - lum(b)), p[1] - q[1] - (lum(a) - lum(b)), p[2] - q[2] - (lum(a) - lum(b)))
  return l < 75 && (c < 26 || (c < 48 && Math.min(d, 360 - d) < 22))
}
const DARK = 46

/** Ligne du menton : le bas du visage, étroit, juste sous les yeux et la bouche. */
function chinRow(f: Fig, guess: number): number {
  const at = (x: number, y: number): number => f.px[0][y * f.w + x]
  const dark = (x: number, y: number): boolean => { const c = at(x, y); return !!c && lum(f.pal[c]) < 70 }
  const sk = (x: number, y: number): boolean => f.skin[0][y * f.w + x] === 1
  if (f.w === 24) {
    for (let y = 18; y <= 21; y++) {
      let n = 0
      for (let x = 9; x < 14; x++) if (at(x, y) && !dark(x, y)) n++
      if (n >= 4 && ((dark(8, y) && at(7, y)) || (dark(14, y) && at(15, y))) && (dark(8, y) || dark(14, y)) && !sk(7, y - 1) === !sk(7, y - 1)) {
        // la ligne du dessus est la bouche : plus large
        let m = 0
        for (let x = 7; x < 16; x++) if (at(x, y - 1) && !dark(x, y - 1)) m++
        if (m >= 6) return y
      }
    }
    // sinon, trois lignes sous les yeux
    let e = -1
    for (let y = 14; y <= 18; y++) if (dark(9, y) && dark(13, y) && sk(11, y)) e = y
    return e < 0 ? -1 : Math.min(21, e + 3)
  }
  let eye = -1
  for (let y = Math.max(15, guess - 6); y <= Math.min(26, guess + 2); y++) for (const [a, b] of [[6, 9], [5, 10]]) if (dark(a, y) && dark(b, y) && sk(7, y) && sk(8, y) && (eye < 0 || Math.abs(y - guess + 2) <= 2)) eye = y
  if (eye < 0 || Math.abs(eye - guess + 2) > 3) eye = guess - 2
  let n = 0
  for (let x = 3; x < 13; x++) if (sk(x, eye + 2)) n++
  const wide = n >= 8 && sk(4, eye + 2) && sk(11, eye + 2)
  return eye + (wide ? 3 : 2)
}

export function split(f: Fig, forced?: number[], brim = 99, face = 99, menton = -1, profil: [number, number?] = [0], barbe = -1, gomme?: number[], strand = false): Fig {
  const { w, h } = f
  const g = (v: number, x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : f.px[v][y * w + x])
  const dark = (i: number): boolean => lum(f.pal[i]) < DARK
  let feet = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g(0, x, y)) feet = y
  const found = menton >= 0 ? menton : chinRow(f, f.chin)
  f.sure = found >= 0
  const C = (f.chin = found >= 0 ? found : f.chin)
  f.lean = profil[0]
  f.side = profil[1] ?? C
  const lo = w === 24 ? 9 : 5, hi = w === 24 ? 13 : 10
  // peau : couleurs du visage et du menton
  const skinN = new Map<number, number>()
  f.px.forEach((p, v) => p.forEach((i, k) => { if (i && f.skin[v][k]) skinN.set(i, (skinN.get(i) ?? 0) + 1) }))
  const main = [...skinN].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  f.tone = new Set([...skinN].filter(([i, n]) => n >= 3 && !dark(i)).map(([i]) => i))
  for (const y of [C - 1, C]) for (let x = lo; x <= hi; x++) { const i = g(0, x, y), c = f.pal[i]; if (i && !dark(i) && (hue(c) < 45 || hue(c) > 340) && sat(c) > 0.12 && lum(c) < lum(f.pal[main]) + 5 && lum(c) > 60) f.tone.add(i) }
  // un brun qui couvre l'arrière du crâne est une couleur de cheveux, pas une ombre de peau
  const back = new Map<number, number>()
  for (let y = 0; y < C - 1; y++) for (let x = 0; x < w; x++) { const i = g(1, x, y); if (i) back.set(i, (back.get(i) ?? 0) + 1) }
  for (const [i, n] of back) if (i !== main && n >= (w === 24 ? 9 : 7) && lum(f.pal[i]) < lum(f.pal[main]) * 0.72) f.tone.delete(i)
  // cheveux : famille de couleur du bas de la tête vue de dos
  if (forced) f.hair = new Set(forced)
  else {
    const n = new Map<number, number>(), all = new Map<number, number>()
    for (let y = C - 5; y < C; y++) for (let x = 0; x < w; x++) { const i = g(1, x, y); if (i && lum(f.pal[i]) >= 30 && !f.tone.has(i)) n.set(i, (n.get(i) ?? 0) + 1) }
    for (let v = 0; v < 3; v++) for (let y = 0; y < C; y++) for (let x = 0; x < w; x++) { const i = g(v, x, y); if (i) all.set(i, (all.get(i) ?? 0) + 1) }
    const base = [...n].sort((a, b) => b[1] - a[1])[0]
    f.hair = new Set(base && base[1] >= 3 ? [...all].filter(([i, k]) => i === base[0] || (k >= 3 && lum(f.pal[i]) >= 30 && i !== main && (!f.tone.has(i) || n.has(i)) && lum(f.pal[i]) < 246 && same(f.pal[i], f.pal[base[0]]))).map(([i]) => i) : [])
  }
  if (!forced && f.hair.size) for (let more = true; more;) {
    more = false
    const all = new Map<number, number>()
    for (let v = 0; v < 3; v++) for (let y = 0; y < C; y++) for (let x = 0; x < w; x++) { const i = g(v, x, y); if (i) all.set(i, (all.get(i) ?? 0) + 1) }
    for (const [i, k] of all) if (k >= 3 && !f.hair.has(i) && !f.tone.has(i) && lum(f.pal[i]) >= 30 && [...f.hair].some((j) => ramp(f.pal[i], f.pal[j]))) { f.hair.add(i); more = true }
  }
  // jamais le contour de la peau, ni sa teinte claire, ni le blanc des yeux
  if (!forced) for (const i of [...f.hair]) { const c = f.pal[i], [r, gg, b] = rgb(c); if ((Math.abs(r - 123) < 10 && Math.abs(gg - 70) < 22 && Math.abs(b - 70) < 14) || (hue(c) > 10 && hue(c) < 42 && lum(c) > 190 && sat(c) < 0.35)) f.hair.delete(i) }
  // vêtement : au centre sous le menton, vu de face
  const cc = new Map<number, number>()
  for (let y = C + 2; y <= feet; y++) for (let x = lo; x <= hi; x++) { const i = g(0, x, y); if (i && !dark(i) && !f.tone.has(i)) cc.set(i, (cc.get(i) ?? 0) + 1) }
  const cloth = new Set([...cc].filter(([, n]) => n >= 2).map(([i]) => i))
  const low = new Set<number>()
  for (const v of [0, 1, 2]) for (let y = feet - 2; y <= feet; y++) for (let x = 0; x < w; x++) low.add(g(v, x, y))
  // couleurs du haut de la tête : elles aussi peuvent descendre plus bas (cheveux, ruban)
  const long = (i: number): boolean => i > 0 && !dark(i) && f.hair.has(i) && !cloth.has(i) && !low.has(i)
  f.part = f.px.map(() => new Uint8Array(w * h))
  f.holes = 0
  for (let v = 0; v < 3; v++) {
    const part = f.part[v], C = v === 2 ? f.side : f.chin
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = g(v, x, y)
      if (!i) continue
      let k = y < C ? HEAD : BODY
      if (y === C) k = v === 0 && x >= lo && x <= hi ? HEAD : v !== 0 && (f.tone.has(i) || (f.hair.has(i) && !cloth.has(i))) && (v === 1 ? x >= lo - 1 && x <= hi + 1 : x <= hi + 1) ? HEAD : BODY
      part[y * w + x] = k
    }
    // épaules plus hautes que le menton
    for (let y = C - 1; y >= C - 3; y--) for (let x = 0; x < w; x++) {
      const i = g(v, x, y)
      if (i && !dark(i) && cloth.has(i) && !f.hair.has(i) && !f.tone.has(i) && part[(y + 1) * w + x] === BODY && (v !== 0 || x < lo || x > hi)) part[y * w + x] = BODY
    }
    for (let more = true; more;) {
      more = false
      for (let y = C; y <= feet - 2; y++) for (let x = 0; x < w; x++) {
        const p = y * w + x, i = g(v, x, y)
        if (part[p] === BODY && long(i) && N4.some(([dx, dy]) => part[(y + dy) * w + x + dx] === HEAD && x + dx >= 0 && x + dx < w && long(g(v, x + dx, y + dy)))) { part[p] = HEAD; more = true }
      }
    }
    // contour noir : partagé quand il touche les deux pièces, sinon à la pièce qu'il borde
    const set: [number, number][] = []
    for (let y = C - 1; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, i = g(v, x, y)
      if (!i || !dark(i) || (y < C && part[p] === HEAD)) continue
      if (v === 0 && y === C && x >= lo && x <= hi) continue
      let hd = 0, bd = 0
      for (const [dx, dy] of N4) { const j = g(v, x + dx, y + dy); if (!j || dark(j)) continue; if (part[(y + dy) * w + x + dx] === HEAD) hd++; else bd++ }
      if (hd) set.push([p, bd || (v === 0 && y <= C + 1 && x >= lo - 1 && x <= hi + 1) ? BOTH : HEAD])
    }
    for (const [p, k] of set) part[p] = k
    if (gomme && gomme[0] === v) for (let y = gomme[3]; y <= Math.min(h - 1, gomme[4]); y++) for (let x = gomme[1]; x <= gomme[2]; x++) if (part[y * w + x]) part[y * w + x] = BODY
    // barbe : de face, le blanc sous la bouche ; de profil, tout ce qui pend devant
    if (barbe >= 0 && v !== 1) for (let y = C; y <= C + 3; y++) for (let x = v ? 0 : lo; x <= (v ? barbe : hi); x++) { const i = g(v, x, y); if (i && (v || (sat(f.pal[i]) < 0.2 && lum(f.pal[i]) > 130)) && [part[(y - 1) * w + x], part[y * w + x - 1], part[y * w + x + 1]].includes(HEAD)) part[y * w + x] = HEAD }
    // mèches oubliées d'un personnage à cheveux longs : ce qui dépasse à hauteur du cou alors que le corps est plus étroit dessous
    if (strand) {
      let e0 = w, e1 = 0
      for (let y = C + 3; y <= Math.min(feet - 1, C + 6); y++) for (let x = 0; x < w; x++) if (part[y * w + x] & BODY && !(f.hair.has(g(v, x, y)) && !cloth.has(g(v, x, y)))) { e0 = Math.min(e0, x); e1 = Math.max(e1, x) }
      for (let y = C - 2; y <= C + 4; y++) for (let x = 0; x < w; x++) { const p = y * w + x, i = g(v, x, y); if ((x < e0 || x > e1) && (part[p] === BODY || (part[p] === BOTH && y > C)) && (f.hair.has(i) || lum(f.pal[i]) < 75)) part[p] = 0 }
    }
    for (let y = C + 1; y < h; y++) for (let x = 0; x < w; x++) if (part[y * w + x] === HEAD) f.holes++
  }
  f.flesh = f.px.map((p, v) => p.map((i, k) => {
    if (!i || dark(i)) return 0
    // orange vif et paille : tissu ou chapeau ; paille couleur peau : seulement sous le bord
    if (sat(f.pal[i]) > 0.6 || (hue(f.pal[i]) > 38 && hue(f.pal[i]) < 340) || Math.floor(k / w) < C - face) return 0
    if (f.skin[v][k]) return 1
    if (!f.tone.has(i) || (f.hair.has(i) && f.part[v][k] & HEAD)) return 0
    // l'ombre de peau classique (épaules, jambes) en est toujours
    const [r, gg, b] = rgb(f.pal[i])
    if (Math.abs(r - 222) < 8 && Math.abs(gg - 158) < 14 && Math.abs(b - 119) < 12) return 1
    const x = k % w, y = Math.floor(k / w)
    return N4.some(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && f.skin[v][(y + dy) * w + x + dx] === 1) ? 1 : 0
  }))
  // pixels à teindre : la couleur des cheveux, sauf les traits du visage (petits îlots entourés de peau)
  f.tint = f.px.map((p, v) => {
    const out = new Uint8Array(w * h), seen = new Uint8Array(w * h)
    for (let s = 0; s < w * h; s++) {
      if (Math.floor(s / w) < C - brim || seen[s] || !p[s] || !f.hair.has(p[s]) || !(f.part[v][s] & HEAD)) continue
      const todo = [s], grp: number[] = []
      seen[s] = 1
      while (todo.length) { const q = todo.pop()!; grp.push(q); const x = q % w, y = Math.floor(q / w); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, k = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || Y < C - brim || seen[k] || !f.hair.has(p[k]) || !(f.part[v][k] & HEAD)) continue; seen[k] = 1; todo.push(k) } }
      const inFace = v !== 1 && grp.every((q) => { const x = q % w, y = Math.floor(q / w); return y >= C - 5 && y <= C && (v === 0 ? x >= lo - 1 && x <= hi + 1 : x <= (w === 24 ? 11 : 7)) })
      if (!(inFace && grp.length <= 5)) for (const q of grp) out[q] = 1
    }
    return out
  })
  return f
}

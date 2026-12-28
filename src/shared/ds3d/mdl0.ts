// Modèle DS (fichier BMD0) -> triangles groupés par matériau, avec leurs textures en RGBA (logique pure).
// Le bloc MDL0 contient pour chaque modèle : nœuds (positions), matériaux, formes (listes de commandes 3D) et un petit
// programme qui dit dans quel ordre poser nœuds, matériaux et formes.
import type { NodePose } from './anim'
import { g3dBlocks, g3dDict, s16, s32, u16, u32, u8 } from './g3d'
import { identity, mul, runDisplayList, type GxVertex, type Mtx } from './gx'
import { parseTex0, type Tex0 } from './tex0'

export interface DsMeshPart {
  material: string
  texture: number // place dans DsModel.textures, -1 sans texture
  textureName?: string // nom de la texture voulue par le matériau
  wrap: [number, number] // par axe : 0 bord étiré, 1 répété, 2 répété en miroir
  alpha: number // 0-31 (31 opaque)
  cull: 0 | 1 | 2 | 3 // faces montrées : bit 0 arrière, bit 1 avant
  fog?: boolean // pris dans le brouillard
  polyId?: number // identifiant de polygone (contours)
  pos: Float32Array // x y z par sommet, 3 sommets par triangle
  uv: Float32Array // 0-1 = la texture entière
  color: Float32Array // r g b 0-1
}

export interface DsTextureImage {
  w: number
  h: number
  rgba: Uint8Array
}

export interface DsModel {
  name: string
  parts: DsMeshPart[]
  textures: DsTextureImage[]
}

/** Couleurs (0-31) qu'un matériau oppose à la lumière. */
export interface MaterialColors {
  diffuse: [number, number, number]
  ambient: [number, number, number]
  specular: [number, number, number]
  emission: [number, number, number]
}

interface Material {
  name: string
  color: [number, number, number]
  lit: MaterialColors
  polyAttr: number
  texParam: number
  tex: string // nom de la texture (TEX0), '' sans texture
  pal: string
  scale: [number, number]
  trans: [number, number]
}

const fx = (v: number): number => v / 4096
const rgb5 = (v: number): [number, number, number] => [v & 31, (v >> 5) & 31, (v >> 10) & 31]

// Position, rotation et échelle d'un nœud, en matrice.
function nodeMatrix(b: Uint8Array, o: number, pose?: NodePose): Mtx {
  const flag = u16(b, o)
  let p = o + 4
  const m = identity()
  let t = [0, 0, 0]
  if (!(flag & 1)) {
    t = [fx(s32(b, p)), fx(s32(b, p + 4)), fx(s32(b, p + 8))]
    p += 12
  }
  if (!(flag & 2)) {
    if (flag & 8) {
      // rotation « pivot » : une ligne et une colonne à ±1, le reste tiré de deux nombres
      const a = fx(s16(b, p))
      const bb = fx(s16(b, p + 2))
      p += 4
      const sel = (flag >> 4) & 15
      const pr = Math.floor(sel / 3)
      const pc = sel % 3
      m.fill(0, 0, 9)
      m[pr * 3 + pc] = flag & 0x100 ? -1 : 1
      const rows = [0, 1, 2].filter((r) => r !== pr)
      const cols = [0, 1, 2].filter((c) => c !== pc)
      m[rows[0] * 3 + cols[0]] = a
      m[rows[0] * 3 + cols[1]] = bb
      m[rows[1] * 3 + cols[0]] = flag & 0x200 ? -bb : bb
      m[rows[1] * 3 + cols[1]] = flag & 0x400 ? -a : a
    } else {
      m[0] = fx(s16(b, o + 2))
      for (let i = 1; i < 9; i++) m[i] = fx(s16(b, p + (i - 1) * 2))
      p += 16
    }
  }
  let s = flag & 4 ? [1, 1, 1] : [fx(s32(b, p)), fx(s32(b, p + 4)), fx(s32(b, p + 8))]
  // une animation remplace ce qu'elle donne (position, rotation, échelle), le reste vient du modèle
  if (pose?.t) t = pose.t
  if (pose?.r) for (let i = 0; i < 9; i++) m[i] = pose.r[i]
  if (pose?.s) s = pose.s
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r * 3 + c] *= s[r]
  m[9] = t[0]
  m[10] = t[1]
  m[11] = t[2]
  return m
}

function materials(b: Uint8Array, o: number): Material[] {
  const list = g3dDict(b, o + 4).map(({ name, at }): Material => {
    const d = o + u32(b, at)
    const diff = u32(b, d + 4)
    const spec = u32(b, d + 8)
    const flag = u16(b, d + 0x1e)
    let p = d + 0x2c
    let scale: [number, number] = [1, 1]
    let trans: [number, number] = [0, 0]
    if (!(flag & 2)) {
      scale = [fx(s32(b, p)), fx(s32(b, p + 4))]
      p += 8
    }
    if (!(flag & 4)) p += 4
    if (!(flag & 8)) trans = [fx(s32(b, p)), fx(s32(b, p + 4))]
    return {
      name,
      // la couleur diffuse sert de couleur des sommets quand le bit 15 est mis
      color: diff & 0x8000 ? rgb5(diff) : [31, 31, 31],
      lit: { diffuse: rgb5(diff), ambient: rgb5(diff >> 16), specular: rgb5(spec), emission: rgb5(spec >> 16) },
      polyAttr: u32(b, d + 0x0c),
      texParam: u32(b, d + 0x14),
      tex: '',
      pal: '',
      scale,
      trans
    }
  })
  // listes texture -> matériaux et palette -> matériaux, par nom (l'ordre n'est pas celui du bloc TEX0)
  const bind = (dictAt: number, key: 'tex' | 'pal'): void =>
    g3dDict(b, dictAt).forEach(({ name, at }) => {
      const l = o + u16(b, at)
      for (let k = 0; k < u8(b, at + 2); k++) {
        const mat = list[u8(b, l + k)]
        if (mat) mat[key] = name
      }
    })
  bind(o + u16(b, o), 'tex')
  bind(o + u16(b, o + 2), 'pal')
  return list
}

// Taille (octets) de chaque instruction du programme du modèle, code compris ; NODEMIX à part.
const SBC: Record<number, number> = {
  0x00: 1, 0x02: 3, 0x03: 2, 0x04: 2, 0x24: 2, 0x44: 2, 0x05: 2, 0x06: 4, 0x26: 5, 0x46: 5, 0x66: 6,
  0x07: 2, 0x27: 3, 0x47: 3, 0x67: 4, 0x08: 2, 0x28: 3, 0x48: 3, 0x68: 4, 0x0a: 9, 0x0b: 1, 0x2b: 1, 0x0c: 3, 0x0d: 3
}

export interface BmdOptions {
  /** Animation de morceaux (BCA0) : ce que chaque nœud change, par numéro. */
  pose?: (NodePose | undefined)[]
  textures?: Tex0 // textures rangées dans un autre fichier (cherchées avant celles du modèle)
  /** Dernier recours pour une texture que ni l'un ni l'autre ne contient. */
  fallback?: (texture: string) => Tex0 | undefined
  /** Éclairage : couleur 0-31 d'un sommet selon sa normale et les lumières allumées pour le matériau (bits 0-3). */
  shade?: (normal: [number, number, number], lights: number, own: MaterialColors) => [number, number, number]
  missing?: (texture: string) => void // texture nommée par un matériau mais introuvable
  hidden?: ReadonlySet<number> // nœuds éteints par une animation de visibilité (cinématiques d'Unys)
  swap?: ReadonlyMap<string, { tex: string; pal: string }> // images d'une animation de texture, par matériau
  /** Échelle de texture 0 au repos lue comme 1 : c'est l'animation qui la pose (lampes, vue en 3D d'Unys). */
  unit0?: boolean
  listScale?: boolean // voir GxState (mécanismes d'Unys en 3D seulement : les autres dessins ne changent pas)
  /** Axes de la caméra (droite, haut, arrière) : les morceaux « tournés vers la caméra » la regardent (Colonnes Lances). */
  billboard?: number[]
}

/** La matrice garde sa place et ses échelles, mais prend les axes de la caméra. */
function faceCamera(m: Mtx, axes: number[]): Mtx {
  const out = Float64Array.from(m)
  for (let r = 0; r < 3; r++) {
    const k = Math.hypot(m[r * 3], m[r * 3 + 1], m[r * 3 + 2])
    for (let c = 0; c < 3; c++) out[r * 3 + c] = axes[r * 3 + c] * k
  }
  return out
}

/** Premier modèle du fichier BMD0 (avec ses textures), ou null si le fichier n'en est pas un. */
export function parseBmd(b: Uint8Array, opts: BmdOptions = {}): DsModel | null {
  const blocks = g3dBlocks(b)
  const mdl = blocks.get('MDL0')
  if (mdl === undefined) return null
  const first = g3dDict(b, mdl + 8)[0]
  if (!first) return null
  const m = mdl + u32(b, first.at)
  const posScale = fx(s32(b, m + 0x1c))
  const nodes = g3dDict(b, m + 0x40).map(({ at }, i) => nodeMatrix(b, m + 0x40 + u32(b, at), opts.pose?.[i]))
  // pose de référence inversée de chaque nœud (84 octets : matrice 4x3 puis 3x3 des normales), pour les mélanges
  const evp = u32(b, m + 0x10)
  const bindInverse = (node: number): Mtx => {
    const at = m + evp + node * 84
    if (!evp || at + 48 > b.length) return identity()
    return Float64Array.from({ length: 12 }, (_, k) => fx(s32(b, at + k * 4)))
  }
  const mats = materials(b, m + u32(b, m + 8))
  if (opts.swap) for (const ma of mats) Object.assign(ma, opts.swap.get(ma.name))
  const shpBlock = m + u32(b, m + 0x0c)
  const shapes = g3dDict(b, shpBlock).map(({ at }) => {
    const d = shpBlock + u32(b, at)
    return { dl: d + u32(b, d + 8), size: u32(b, d + 12) }
  })
  const tex0At = blocks.get('TEX0')
  const tex0 = tex0At === undefined ? null : parseTex0(b, tex0At)
  const textures: DsTextureImage[] = []
  const texKey = new Map<string, number>()
  const sources = [opts.textures, tex0].filter((x): x is Tex0 => !!x)
  const texOf = (mat: Material): number => {
    let n = 0
    let t = -1
    while (n < sources.length && (t = sources[n].textures.findIndex((x) => x.name === mat.tex)) < 0) n++
    let src: Tex0 | undefined = sources[n]
    if (!src && mat.tex) {
      src = opts.fallback?.(mat.tex)
      if (src) {
        t = src.textures.findIndex((x) => x.name === mat.tex)
        n = sources.push(src) - 1
      }
    }
    if (!src) {
      if (mat.tex) opts.missing?.(mat.tex)
      return -1
    }
    const p = Math.max(0, src.palettes.findIndex((x) => x.name === mat.pal))
    const key = `${n}:${t}:${p}`
    let i = texKey.get(key)
    if (i === undefined) {
      const info = src.textures[t]
      const rgba = src.decode(t, p)
      i = rgba ? textures.push({ w: info.w, h: info.h, rgba }) - 1 : -1
      texKey.set(key, i)
    }
    return i
  }

  const parts = new Map<number, { mat: Material; tex: number; pos: number[]; uv: number[]; color: number[] }>()
  const world: Mtx[] = []
  const stack: Mtx[] = []
  let cur = identity()
  let mat = 0
  let visible = true
  const draw = (s: number): void => {
    const shp = shapes[s]
    const ma = mats[mat]
    if (!shp || !ma || !visible) return
    const tex = texOf(ma)
    let part = parts.get(mat)
    if (!part) parts.set(mat, (part = { mat: ma, tex, pos: [], uv: [], color: [] }))
    const w = tex >= 0 ? textures[tex].w : 1
    const h = tex >= 0 ? textures[tex].h : 1
    const out = part
    const [su, sv] = opts.unit0 ? [ma.scale[0] || 1, ma.scale[1] || 1] : ma.scale
    const put = (v: GxVertex): void => {
      out.pos.push(...v.p)
      out.uv.push((v.st[0] / w) * su + ma.trans[0], (v.st[1] / h) * sv + ma.trans[1])
      out.color.push(v.c[0] / 31, v.c[1] / 31, v.c[2] / 31)
    }
    const shade = opts.shade
    const light = shade && ((n: [number, number, number]) => shade(n, ma.polyAttr & 15, ma.lit))
    runDisplayList(b, shp.dl, shp.size, { mtx: cur, stack, color: ma.color, posScale, shade: light, listScale: opts.listScale }, (a, b2, c) => {
      put(a)
      put(b2)
      put(c)
    })
  }

  let o = m + u32(b, m + 4)
  for (let guard = 0; guard < 100000 && o < b.length; guard++) {
    const op = b[o]
    if (op === 0x01) break
    if (op === 0x09) {
      // mélange de matrices (parties articulées, ex. herbe qui ondule) : pour chaque articulation, matrice de
      // la pose de référence inversée puis matrice de l'articulation, pondérées (poids sur 256)
      const dst = b[o + 1]
      const n = b[o + 2]
      const acc = new Float64Array(12)
      for (let i = 0; i < n; i++) {
        const node = b[o + 4 + i * 3]
        const joint = stack[b[o + 3 + i * 3]] ?? world[node] ?? identity()
        const r = b[o + 5 + i * 3] / 256
        const blended = mul(bindInverse(node), joint)
        for (let k = 0; k < 12; k++) acc[k] += blended[k] * r
      }
      stack[dst] = acc
      o += 3 + n * 3
      continue
    }
    const len = SBC[op]
    if (len === undefined) break
    if (op === 0x07 && opts.billboard) cur = faceCamera(cur, opts.billboard)
    switch (op & 0x1f) {
      case 0x02: visible = opts.hidden ? !opts.hidden.has(b[o + 1]) : (b[o + 2] & 1) === 1; break
      case 0x03: cur = stack[b[o + 1]] ?? cur; break
      case 0x04: mat = b[o + 1]; break
      case 0x05: draw(b[o + 1]); break
      case 0x06: {
        const node = b[o + 1]
        const parent = b[o + 2]
        const src = op === 0x46 ? b[o + 4] : op === 0x66 ? b[o + 5] : -1
        const base = src >= 0 && stack[src] ? stack[src] : node === parent ? identity() : world[parent] ?? identity()
        cur = mul(nodes[node] ?? identity(), base)
        world[node] = cur
        if (op === 0x26 || op === 0x66) stack[b[o + 4]] = cur
        break
      }
    }
    o += len
  }

  const name = first.name
  return {
    name,
    textures,
    parts: [...parts.values()]
      .filter((p) => p.pos.length)
      .map((p): DsMeshPart => ({
        material: p.mat.name,
        textureName: p.mat.tex,
        texture: p.tex,
        wrap: [0, 1].map((i) => ((p.mat.texParam >> (16 + i)) & 1 ? ((p.mat.texParam >> (18 + i)) & 1 ? 2 : 1) : 0)) as [number, number],
        alpha: (p.mat.polyAttr >> 16) & 31,
        cull: ((p.mat.polyAttr >> 6) & 3) as 0 | 1 | 2 | 3,
        fog: ((p.mat.polyAttr >> 15) & 1) === 1,
        polyId: (p.mat.polyAttr >> 24) & 63,
        pos: Float32Array.from(p.pos),
        uv: Float32Array.from(p.uv),
        color: Float32Array.from(p.color)
      }))
  }
}

/** Boîte englobante des sommets (contrôle et cadrage). */
export function modelBox(model: DsModel): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const p of model.parts)
    for (let i = 0; i < p.pos.length; i += 3)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], p.pos[i + k])
        max[k] = Math.max(max[k], p.pos[i + k])
      }
  return { min, max }
}


// Marionnettes des sprites de combat (format MCSS de la DS) : lecteur d'animation pur, sans Node ni DOM.
//
// Un monstre = une image de pièces (feuille 256x128) + un « mannequin » : plusieurs multi-cellules (poses),
// chacune faite de nœuds (une pièce + une séquence de mouvement). L'animation multi-cellules dit quelle pose
// montrer et pendant combien de temps ; chaque nœud rejoue sa propre séquence de mouvement.
//
// Repère : l'origine est le point d'ancrage du jeu (centre du sprite, au sol), x vers la droite, y vers le BAS
// (convention canvas). Le jeu travaille y vers le haut ; l'inversion est faite ici.

/** Séquence d'animation (cellules ou multi-cellules). */
export interface PuppetSeq {
  /** Mode : 0 = une fois, 1 = en boucle, 2 = aller-retour une fois, 3 = aller-retour en boucle. */
  m: 0 | 1 | 2 | 3
  /** Image de reprise de la boucle. */
  ls: number
  /**
   * Images : [durée (60e de s), index, tx, ty, rot, sx, sy]. Les derniers champs peuvent manquer :
   * tx,ty = 0 ; rot = 0 (65536 = un tour) ; sx,sy = 1.
   */
  f: number[][]
}

/** Nœud d'une multi-cellule : [séquence de cellule, x, y, emplacement d'animation, mode (0 = repart, 1 = continue)]. */
export type PuppetNode = [number, number, number, number, number]

export interface Puppet {
  /** Taille de l'image de la pièce et décalage donnés par le fichier (infos, non utilisés pour dessiner). */
  w: number
  h: number
  ox: number
  oy: number
  /** Cellules : [x, y, w, h, s, t, x2, y2, w2, h2, s2, t2] en pixels ; (x,y) = coin haut-gauche, y vers le haut, (s,t) = place dans la feuille. */
  cells: number[][]
  /** Séquences de mouvement des cellules (index de cellule dans `cells`). */
  anims: PuppetSeq[]
  /** Poses : liste de nœuds. */
  mcs: PuppetNode[][]
  /** Animation de repos (index de pose dans `mcs`). */
  multi: PuppetSeq
  /** Tout repart de zéro à chaque boucle de l'animation de repos. */
  restart?: boolean
  /** Pause entre deux boucles : pose spéciale (sinon celle en cours) et numéros des nœuds qui bougent encore. */
  rest?: { pose?: PuppetSeq; nodes: number[] }
}

/** Ce qui s'ajoute au temps pour dessiner une image. */
export interface PuppetPose {
  /** Pause entre deux boucles : images écoulées depuis son début. */
  rest?: number
  /** Paupières fermées. */
  closed?: boolean
}

export interface PuppetQuad {
  /** Rang dans l'ordre d'envoi du jeu : chaque pièce est un peu plus loin que la précédente. */
  z: number
  sx: number
  sy: number
  sw: number
  sh: number
  /** Matrice façon `setTransform` : le rectangle (0,0,sw,sh) est dessiné à son endroit dans l'espace du sprite. */
  m: [number, number, number, number, number, number]
}

type Mat = [number, number, number, number, number, number]
const ID: Mat = [1, 0, 0, 1, 0, 0]
const mul = (A: Mat, B: Mat): Mat => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
]
const trans = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
// Rotation du jeu (65536 = un tour, sens horaire à l'écran) = rotate() de canvas avec le même angle.
const rot = (r: number): Mat => {
  if (!r) return ID
  const a = (r / 65536) * 2 * Math.PI
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [c, s, -s, c, 0, 0]
}
const scale = (sx: number, sy: number): Mat => [sx, 0, 0, sy, 0, 0]

// Ligne de temps d'une séquence : ordre des images jouées, durées, début de boucle.
interface Timeline {
  order: number[]
  starts: number[]
  total: number
  loopAt: number // temps de reprise, -1 = pas de boucle
}
const cache = new WeakMap<PuppetSeq, Timeline>()

function timeline(s: PuppetSeq): Timeline {
  const hit = cache.get(s)
  if (hit) return hit
  const n = s.f.length
  const order: number[] = []
  for (let i = 0; i < n; i++) order.push(i)
  const ping = s.m >= 2
  const loop = s.m === 1 || s.m === 3
  const ls = Math.min(Math.max(s.ls | 0, 0), Math.max(n - 1, 0))
  if (ping) for (let i = n - 2; i >= (loop ? ls + 1 : 0); i--) order.push(i)
  const starts: number[] = []
  let t = 0
  for (const i of order) {
    starts.push(t)
    t += Math.max(s.f[i][0] | 0, 0)
  }
  const tl = { order, starts, total: t, loopAt: loop ? starts[ls] ?? 0 : -1 }
  cache.set(s, tl)
  return tl
}

// Temps ramené dans la séquence (boucle ou arrêt sur la dernière image).
function wrap(tl: Timeline, t: number): number {
  if (t < tl.total) return t
  if (tl.loopAt < 0 || tl.total - tl.loopAt <= 0) return Math.max(tl.total - 1, 0)
  return tl.loopAt + ((t - tl.loopAt) % (tl.total - tl.loopAt))
}

/** Position (dans `order`) de l'image jouée au temps t. */
function posAt(tl: Timeline, t: number): number {
  const w = wrap(tl, t)
  let p = 0
  while (p + 1 < tl.order.length && tl.starts[p + 1] <= w) p++
  return p
}

const frameOf = (s: PuppetSeq, t: number): number[] | undefined => {
  if (!s.f.length) return undefined
  const tl = timeline(s)
  return s.f[tl.order[posAt(tl, t)]]
}

/** Durée (en 60e de seconde) de la partie qui se répète de l'animation de repos (ou sa durée totale si elle ne boucle pas). */
export function puppetLength(p: Puppet): number {
  const tl = timeline(p.multi)
  return tl.loopAt >= 0 ? tl.total - tl.loopAt : tl.total
}

// État des emplacements d'animation de cellule au temps t : { séquence, départ }.
function slotStates(p: Puppet, multi: PuppetSeq, t: number): Map<number, [number, number]> {
  const tl = timeline(multi)
  const slots = new Map<number, [number, number]>()
  let prev = -1
  let cur = 0
  let pos = 0
  let guard = 0
  const loopLen = tl.loopAt >= 0 ? tl.total - tl.loopAt : 0
  // temps très long : on se replace quelques boucles avant (l'état reste périodique)
  if (loopLen > 0 && t > tl.loopAt + loopLen * 4) t -= Math.floor((t - tl.loopAt) / loopLen - 3) * loopLen
  while (cur <= t && tl.order.length && guard++ < 4000) {
    const fr = multi.f[tl.order[pos]]
    const mc = fr[1]
    if (mc !== prev) {
      for (const nd of p.mcs[mc] ?? []) {
        const old = slots.get(nd[3])
        if (!old || nd[4] === 0 || old[0] !== nd[0]) slots.set(nd[3], [nd[0], cur])
      }
      prev = mc
    }
    const d = Math.max(fr[0] | 0, 0)
    cur += d
    pos++
    if (pos >= tl.order.length) {
      if (tl.loopAt < 0 || loopLen <= 0) break
      pos = tl.order.findIndex((_, i) => tl.starts[i] >= tl.loopAt)
    }
    if (d === 0 && guard > 3000) break
  }
  return slots
}

/** Pièces à dessiner au temps t (images à 60 par seconde, arrondi vers le bas), dans l'ordre de dessin (fond d'abord). */
export function puppetQuads(p: Puppet, t: number, pose: PuppetPose = {}): PuppetQuad[] {
  const resting = pose.rest !== undefined && p.rest ? p.rest : null
  const multi = resting?.pose ?? p.multi
  // pose spéciale : montrée depuis son début, sans avancer
  const tt = resting?.pose ? 0 : Math.max(Math.floor(t), 0)
  const extra = resting ? Math.max(Math.floor(pose.rest!), 0) : 0
  const mf = frameOf(multi, tt)
  if (!mf) return []
  const nodes = p.mcs[mf[1]]
  if (!nodes) return []
  const slots = slotStates(p, multi, tt)
  const base = mul(mul(trans(mf[2] ?? 0, mf[3] ?? 0), rot(mf[4] ?? 0)), scale(mf[5] ?? 1, mf[6] ?? 1))
  const out: PuppetQuad[] = []
  let z = 0
  for (const [i, nd] of nodes.entries()) {
    const st = slots.get(nd[3])
    const seq = p.anims[nd[0]]
    const more = extra && resting?.nodes.includes(i) ? extra : 0
    const cf = seq ? frameOf(seq, tt + more - (st && st[0] === nd[0] ? st[1] : 0)) : undefined
    if (!cf) continue
    const cell = p.cells[cf[1]]
    if (!cell) continue
    const nm = mul(
      mul(base, trans((cf[2] ?? 0) + nd[1], (cf[3] ?? 0) + nd[2])),
      mul(rot(cf[4] ?? 0), scale(cf[5] ?? 1, cf[6] ?? 1)),
    )
    // le second rectangle (les yeux) est envoyé d'abord, donc devant ; les yeux fermés sont juste en dessous dans la feuille
    for (const o of [6, 0]) {
      const w = cell[o + 2]
      const h = cell[o + 3]
      if (!(w > 0) || !(h > 0)) continue
      out.push({ z: z++, sx: cell[o + 4], sy: cell[o + 5] + (o === 6 && pose.closed ? h : 0), sw: w, sh: h, m: mul(nm, trans(cell[o], -cell[o + 1])) })
    }
  }
  // Le jeu dessine avec un tampon de profondeur : chaque pièce soumise est plus LOIN que la précédente
  // (z -= 0x100). Pour un dessin « du fond vers l avant » (peintre), on inverse donc l ordre.
  return out.reverse()
}

/** Boîte englobante maximale sur une boucle (échantillonnée), dans le repère de puppetQuads. */
export function puppetBounds(p: Puppet): { x0: number; y0: number; x1: number; y1: number } {
  const tl = timeline(p.multi)
  const span = Math.max(tl.total, 1)
  const step = Math.max(1, Math.floor(span / 90))
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let t = 0; t < span; t += step) {
    for (const q of puppetQuads(p, t)) {
      const [a, b, c, d, e, f] = q.m
      for (const [u, v] of [[0, 0], [q.sw, 0], [0, q.sh], [q.sw, q.sh]]) {
        const x = a * u + c * v + e
        const y = b * u + d * v + f
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x0 === Infinity ? { x0: 0, y0: 0, x1: 0, y1: 0 } : { x0, y0, x1, y1 }
}

/** Boîte (pixels entiers inclus, repère de puppetQuads) des pixels non transparents au temps t ; null si vide. */
export function puppetSilhouette(
  p: Puppet,
  t: number,
  opaque: (sx: number, sy: number) => boolean,
): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const q of puppetQuads(p, t)) {
    const [a, b, c, d, e, f] = q.m
    const det = a * d - b * c
    if (!det) continue
    const xs = [e, a * q.sw + e, c * q.sh + e, a * q.sw + c * q.sh + e]
    const ys = [f, b * q.sw + f, d * q.sh + f, b * q.sw + d * q.sh + f]
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const dx = x + 0.5 - e
        const dy = y + 0.5 - f
        const u = (d * dx - c * dy) / det
        const v = (-b * dx + a * dy) / det
        if (u < 0 || v < 0 || u >= q.sw || v >= q.sh || !opaque(q.sx + Math.floor(u), q.sy + Math.floor(v))) continue
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 }
}

/**
 * Où tombe l'origine de la marionnette dans l'image seule 96x96 (image seule = pose t=0 rendue, centrée sur
 * le cadre d'animation du fichier). Dessiner la marionnette en (hautGaucheImageSeule + x, ... + y) la superpose.
 * Estimation tirée des infos du fichier : exacte pour la plupart (écart <= 3 px dans 90 % des cas, jusqu'à
 * ~15 px pour certains volants / grands monstres). Pour l'exact, voir puppetOriginInStill.
 */
export function puppetOriginEstimate(p: Puppet): { x: number; y: number } {
  return { x: 48 - p.ox, y: 48 + p.h / 2 - p.oy }
}

/**
 * Origine exacte de la marionnette dans l'image seule : aligne la silhouette de la pose t=0 (lue dans la feuille
 * via `opaque`) sur celle de l'image seule (boîte des pixels non transparents, coordonnées entières incluses).
 */
export function puppetOriginInStill(
  p: Puppet,
  opaque: (sx: number, sy: number) => boolean,
  stillBox: { x0: number; y0: number },
): { x: number; y: number } {
  const b = puppetSilhouette(p, 0, opaque)
  return b ? { x: stillBox.x0 - b.x0, y: stillBox.y0 - b.y0 } : puppetOriginEstimate(p)
}

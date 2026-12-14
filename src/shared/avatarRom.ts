// Personnage composé à partir des sprites de marche de la ROM : un personnage du jeu entier (corps et visage),
// avec la coiffure et le chapeau d'autres personnages, découpés par avatarSeg. Couleurs changées par pièce.
// Les planches arrivent du cache utilisateur (jamais commitées) en couleurs indexées : 9 images de 16x32,
// dans l'ordre de npcMove.frameFor (face, dos, côté, puis marche face x2, dos x2, côté x2), 18 avec la course.
import { BODY_SPRITES, CLOTH_COLORS, HAIR_COLORS, LF, PIECE_NONE, SKIN_COLORS, type Look, type PieceLists } from './avatar'
import { ACC, BOTTOM, FACE, FRAME_COUNT, FRAME_H, FRAME_W, HAIR, HAT, RUN_FRAME_COUNT, SHOES, TOP, at, lum, px, segment, type PartSheet, type Seg } from './avatarSeg'

export { FRAME_COUNT, FRAME_H, FRAME_W, RUN_FRAME_COUNT, segment, type PartSheet } from './avatarSeg'

export interface RgbaSheet {
  width: number
  height: number
  data: Uint8ClampedArray
}

export type Slot = keyof PieceLists
export const SLOTS: Slot[] = ['body', 'hair', 'hat']

// Course (images 9-17 de Red/Leaf) -> image de marche d'un PNJ qui n'a que 9 images.
const RUN_TO_WALK = [0, 3, 4, 1, 5, 6, 2, 7, 8]
const BACK_FRAMES = [1, 5, 6, 12, 13, 14] // images vues de dos (marche puis course)
const frameOf = (g: Seg, f: number): number => (f < g.frames ? f : RUN_TO_WALK[f - FRAME_COUNT] ?? 0)

// La pièce couvre le haut de la tête vue de face (première ligne colorée).
function coversTop(g: Seg, labels: number[]): boolean {
  for (let y = 0; y < FRAME_H; y++) {
    let any = false, mine = false
    for (let x = 0; x < FRAME_W; x++) {
      const i = at(g.s, 0, x, y)
      if (!g.s.pixels[i] || g.outline.has(g.s.pixels[i])) continue
      any = true
      if (labels.includes(g.lab[i])) mine = true
    }
    if (any) return mine
  }
  return false
}
const hatCovers = (g: Seg): boolean => coversTop(g, [HAT])
// Coiffure d'un personnage : ses cheveux, plus son ruban ou sa fleur (un « chapeau » qui ne couvre pas la tête).
const hairLabels = (g: Seg): number[] => (hatCovers(g) ? [HAIR] : [HAIR, HAT])
const fullHair = (g: Seg): boolean => coversTop(g, [...hairLabels(g), FACE]) // le crâne d'un chauve compte

// Pièces proposées : numéros d'image ROM, sans doublon (même dessin de face, dos et côté).
const listCache = new WeakMap<Record<number, PartSheet>, PieceLists>()
export function pieceChoices(sheets: Record<number, PartSheet>): PieceLists {
  const cached = listCache.get(sheets)
  if (cached) return cached
  const out: PieceLists = { body: [], hair: [], hat: [] }
  const seen = new Set<string>()
  const playerPal = sheets[BODY_SPRITES[0]]?.pal.join()
  for (const id of Object.keys(sheets).map(Number).sort((a, b) => a - b)) {
    const g = segment(sheets[id])
    if (!g) continue
    if (g.s.pal.join() === playerPal && !BODY_SPRITES.includes(id)) continue // autres poses de Red/Leaf (vélo, Surf...)
    const want: Record<Slot, number[] | null> = {
      body: g.feet >= FRAME_H - 4 ? [FACE, ACC, TOP, BOTTOM, SHOES] : null, // nageur : pas de corps
      hair: fullHair(g) ? hairLabels(g) : null, // sous un chapeau : pas de dessus de tête
      hat: hatCovers(g) ? [HAT] : null,
    }
    for (const slot of SLOTS) {
      const labels = want[slot]
      if (!labels) continue
      let key = slot
      for (const f of [0, 1, 2]) for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
        const i = at(g.s, f, x, y)
        if (labels.includes(g.lab[i])) key += `${x},${y},${g.s.pal[g.s.pixels[i]]};`
        else if (slot === 'hair' && g.lab[i] === FACE) key += `${x},${y},s;`
      }
      if (seen.has(key)) continue
      seen.add(key)
      out[slot].push(id)
    }
  }
  listCache.set(sheets, out)
  return out
}

// Nouvelle couleur d'un index : garde l'ombrage d'origine (rapport de luminosité à la moyenne du groupe).
function shade(c: number, target: number, avg: number): number {
  const k = Math.max(0.4, Math.min(1.6, lum(c) / (avg || 1)))
  const ch = (sh: number): number => {
    const t = (target >> sh) & 255
    return k <= 1 ? Math.round(t * k) : Math.round(t + (255 - t) * (k - 1) * 0.8)
  }
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

interface Colors {
  set: Set<number> // cases de palette de la pièce (sans contour ni peau)
  skin: Set<number> // cases de palette de la peau du sprite
}
const colorCache = new WeakMap<Seg, Map<number, Colors>>()
function colorsOf(g: Seg, label: number): Colors {
  let m = colorCache.get(g)
  if (!m) colorCache.set(g, (m = new Map()))
  let c = m.get(label)
  if (!c) {
    c = { set: new Set(), skin: new Set() }
    for (let i = 0; i < g.s.pixels.length; i++) {
      const v = g.s.pixels[i]
      if (!v || g.outline.has(v)) continue
      if (g.skin[i]) c.skin.add(v)
      else if (g.lab[i] === label) c.set.add(v)
    }
    m.set(label, c)
  }
  return c
}
const avgLum = (pal: number[], set: Set<number>): number => [...set].reduce((t, i) => t + lum(pal[i]), 0) / (set.size || 1)


// Compose la planche (18 images avec la course ; count = 1 pour une vignette de face). null si les sprites de la ROM manquent.
export function composeSheet(sheets: Record<number, PartSheet>, look: Look, count?: number): RgbaSheet | null {
  const seg = (v: number): Seg | null => (v === PIECE_NONE ? null : segment(sheets[v - 1]))
  const base = seg(look[LF.body]) ?? segment(sheets[BODY_SPRITES[0]])
  if (!base) return null
  const hat = seg(look[LF.hat])
  let hair = seg(look[LF.hair]) ?? base
  // jamais de tête vide : sans chapeau qui couvre, la coiffure doit couvrir le haut de la tête
  if (!fullHair(hair) && !(hat && hatCovers(hat))) {
    const first = pieceChoices(sheets).hair[0]
    hair = (first !== undefined && segment(sheets[first])) || hair
  }
  const skinT = SKIN_COLORS[look[LF.skin]] ?? -1
  const baseSkin = colorsOf(base, FACE).skin
  const baseSkinAvg = avgLum(base.s.pal, baseSkin)
  // vraie peau du corps seulement (pas l'ombre chaude collée à la peau : sac, bijoux...)
  const trueSkin = new Set<number>()
  for (let i = 0; i < base.s.pixels.length; i++) if (base.skin[i] === 1) trueSkin.add(base.s.pixels[i])
  const baseSkinList = [...trueSkin].map((v) => base.s.pal[v])
  const skinColor = (g: Seg, v: number): number => {
    const c = g.s.pal[v]
    if (skinT >= 0) return shade(c, skinT, g === base ? baseSkinAvg : avgLum(g.s.pal, colorsOf(g, FACE).skin))
    if (g === base || !baseSkinList.length) return c
    return baseSkinList.reduce((b, k) => (Math.abs(lum(k) - lum(c)) < Math.abs(lum(b) - lum(c)) ? k : b)) // teint du corps
  }
  const tint = (g: Seg, label: number, target: number): ((v: number) => number) => {
    const cs = colorsOf(g, label)
    const avg = avgLum(g.s.pal, cs.set)
    return (v) => (target >= 0 && cs.set.has(v) ? shade(g.s.pal[v], target, avg) : g.s.pal[v])
  }
  const keep = (g: Seg) => (v: number): number => g.s.pal[v]
  const hairTint = tint(hair, HAIR, HAIR_COLORS[look[LF.hairColor]] ?? -1)
  const hatTint = hat && tint(hat, HAT, CLOTH_COLORS[look[LF.hatColor]] ?? -1)
  const topTint = tint(base, TOP, CLOTH_COLORS[look[LF.topColor]] ?? -1)
  // cheveux longs du corps sous une autre coiffure : deviennent le tissu du haut (couleur principale du haut)
  const topMain = (): number => {
    const n = new Map<number, number>()
    for (let i = 0; i < FRAME_W * FRAME_H; i++) {
      const y = Math.floor(i / FRAME_W), j = at(base.s, 0, i % FRAME_W, y)
      if (base.lab[j] === TOP && !base.skin[j] && !base.outline.has(base.s.pixels[j])) n.set(base.s.pixels[j], (n.get(base.s.pixels[j]) ?? 0) + 1)
    }
    return base.s.pal[[...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0] ?? 0x888888
  }
  const fabricC = CLOTH_COLORS[look[LF.topColor]] ?? -1
  const fabricT = fabricC >= 0 ? fabricC : topMain()
  const fabricAvg = avgLum(base.s.pal, colorsOf(base, HAIR).set)
  const fabric = (v: number): number => shade(base.s.pal[v], fabricT, fabricAvg)
  // cheveux du corps sous l'autre coiffure (bouchent les trous, jamais de crâne vide) : couleur de l'autre coiffure
  const mainColor = (g: Seg, label: number): number => {
    const n = new Map<number, number>()
    for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
      const j = at(g.s, 0, x, y), v = g.s.pixels[j]
      if (g.lab[j] === label && v && !g.skin[j] && !g.outline.has(v)) n.set(v, (n.get(v) ?? 0) + 1)
    }
    const best = [...n].sort((a, b) => b[1] - a[1])[0]
    return best ? g.s.pal[best[0]] : -1
  }
  const hairC = HAIR_COLORS[look[LF.hairColor]] ?? -1
  const underT = hairC >= 0 ? hairC : mainColor(hair, HAIR)
  const underHair = (v: number): number => (underT >= 0 ? shade(base.s.pal[v], underT, fabricAvg) : base.s.pal[v])
  const botTint = tint(base, BOTTOM, CLOTH_COLORS[look[LF.bottomColor]] ?? -1)
  const outlineC = base.s.pal[[...base.outline][0] ?? 0] ?? 0
  const hideHair = !!hat && hat !== hair && hatCovers(hat)

  const n = count ?? RUN_FRAME_COUNT
  const W = FRAME_W * n
  const data = new Uint8ClampedArray(W * FRAME_H * 4)
  const col = new Int32Array(FRAME_W * FRAME_H)
  const srcG: (Seg | null)[] = new Array(FRAME_W * FRAME_H)
  const srcXY = new Int32Array(FRAME_W * FRAME_H)
  for (let f = 0; f < n; f++) {
    col.fill(-1)
    srcG.fill(null)
    const bf = frameOf(base, f)
    const eyeAt = base.eye + base.bob[bf]
    const headDy = (g: Seg): number => (g === base ? 0 : eyeAt - (g.eye + g.bob[frameOf(g, f)]))
    const draw = (g: Seg, labels: number[], color: (v: number) => number, hide?: (x: number, y: number) => boolean): void => {
      const hf = frameOf(g, f)
      const dy = headDy(g)
      for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
        const i = at(g.s, hf, x, y)
        if (!labels.includes(g.lab[i])) continue
        const ty = y + dy
        if (ty < 0 || ty >= FRAME_H || hide?.(x, ty)) continue
        const v = g.s.pixels[i]
        const o = ty * FRAME_W + x
        col[o] = g.outline.has(v) ? g.s.pal[v] : g.skin[i] ? skinColor(g, v) : color(v)
        srcG[o] = g
        srcXY[o] = (y << 8) | x
      }
    }
    // coiffure cachée au-dessus du bas d'un chapeau qui couvre la tête
    const hatLow = new Int8Array(FRAME_W).fill(-1)
    let hatLine = -1
    if (hat && hideHair) {
      const hf = frameOf(hat, f), dy = headDy(hat)
      for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (hat.lab[at(hat.s, hf, x, y)] === HAT) hatLow[x] = y + dy
      for (const v of hatLow) if (v >= 0) hatLine = hatLine < 0 ? v : Math.min(hatLine, v)
    }
    const underHat = (x: number, y: number): boolean => y < hatLow[x] || y < hatLine
    // à hauteur des yeux et dessous, une coiffure ou un chapeau d'un autre ne couvre jamais le visage du corps (visière, mèche de profil)
    const onFace = (x: number, y: number): boolean => y >= eyeAt - 1 && base.lab[at(base.s, bf, x, y)] === FACE
    // largeur de la tête par ligne (autre coiffure + visage du corps) : les cheveux du corps n'en dépassent pas (chignon, queue de cheval)
    const lo = new Int8Array(FRAME_H).fill(FRAME_W), hi = new Int8Array(FRAME_H).fill(-1)
    const extent = (g: Seg, labels: number[]): void => {
      const gf = frameOf(g, f), dy = headDy(g)
      for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
        const ty = y + dy
        if (ty < 0 || ty >= FRAME_H || !labels.includes(g.lab[at(g.s, gf, x, y)])) continue
        lo[ty] = Math.min(lo[ty], x)
        hi[ty] = Math.max(hi[ty], x)
      }
    }
    if (hair !== base) {
      extent(hair, [...hairLabels(hair), FACE])
      extent(base, [FACE])
      const top = hi.findIndex((v) => v >= 0) // au-dessus de la nouvelle tête : rien (mèche du corps qui dépasserait)
      draw(base, [HAIR], underHair, (x, y) => y > base.chin + base.bob[bf] || y < top || (hi[y] >= 0 && (x < lo[y] || x > hi[y])) || (hideHair && underHat(x, y)))
    }
    if (hair !== base) draw(hair, [FACE], keep(hair), underHat) // forme du crâne de la coiffure
    draw(base, [FACE], keep(base))
    draw(base, [SHOES], keep(base))
    draw(base, [BOTTOM], botTint)
    // vu de dos seulement (le dos serait troué) ; de face et de profil, les mèches qui dépassent sont retirées
    if (hair !== base && BACK_FRAMES.includes(f)) draw(base, [HAIR], fabric, (_x, y) => y <= base.chin + base.bob[bf])
    draw(base, [TOP], topTint)
    draw(hair, hairLabels(hair), (v) => (colorsOf(hair, HAIR).set.has(v) ? hairTint(v) : hair.s.pal[v]), hair === base ? undefined : (x, y) => (hideHair && underHat(x, y)) || onFace(x, y))
    draw(base, [ACC], keep(base))
    if (hat && hatTint) draw(hat, [HAT], hatTint, hat === base ? undefined : onFace)
    seal(col, srcG, srcXY, f, outlineC)
    for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
      const c = col[y * FRAME_W + x]
      if (c < 0) continue
      const i = (y * W + f * FRAME_W + x) * 4
      data[i] = c >> 16
      data[i + 1] = (c >> 8) & 255
      data[i + 2] = c & 255
      data[i + 3] = 255
    }
  }
  return { width: W, height: FRAME_H, data }
}

// Anti-débordement : contour isolé retiré, puis bord ouvert (le pixel d'origine avait un voisin, plus maintenant) refermé.
function seal(col: Int32Array, srcG: (Seg | null)[], srcXY: Int32Array, f: number, outlineC: number): void {
  const isOutline = (o: number): boolean => {
    const g = srcG[o]
    if (!g) return false
    const sy = srcXY[o] >> 8, sx = srcXY[o] & 255
    return g.outline.has(g.s.pixels[at(g.s, frameOf(g, f), sx, sy)])
  }
  const filled = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FRAME_W && y < FRAME_H && col[y * FRAME_W + x] >= 0
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
    const o = y * FRAME_W + x
    if (col[o] < 0 || !isOutline(o)) continue
    // contour qui bordait de la couleur dans son sprite et n'en borde plus aucune ici
    const g = srcG[o]!
    const sy = srcXY[o] >> 8, sx = srcXY[o] & 255
    const hf = frameOf(g, f)
    let colored = false, had = false
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const nx = x + dx, ny = y + dy
      if (filled(nx, ny) && !isOutline(ny * FRAME_W + nx)) colored = true
      const v = px(g.s, hf, sx + dx, sy + dy)
      if (v && !g.outline.has(v)) had = true
    }
    if (had && !colored) col[o] = -1
  }
  const close: number[] = []
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
    const o = y * FRAME_W + x
    const g = srcG[o]
    if (col[o] < 0 || !g || isOutline(o)) continue
    const sy = srcXY[o] >> 8, sx = srcXY[o] & 255
    const hf = frameOf(g, f)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= FRAME_W || ny >= FRAME_H || filled(nx, ny)) continue
      if (px(g.s, hf, sx + dx, sy + dy)) {
        close.push(o)
        break
      }
    }
  }
  for (const o of close) col[o] = outlineC
}

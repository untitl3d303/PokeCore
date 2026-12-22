// Compose une image de combat de Platine (256 x 192) : décor, créatures, images et particules.
import type { Img } from '../dsImg'
import type { G4BallData, G4BallState } from './ball'
import { drawSystem, rgb555, stamp, stampOverlay } from './draw'
import type { G4Bundle, G4Mon, G4State } from './types'

export interface G4Stage {
  back: Img // 256 x 192, décor et plateformes
  mons: (Img | null)[] // par camp : 0 joueur, 1 adversaire, 2 et 3 en double
  places: { x: number; y: number }[] // centre de chaque image
  alt?: Img | null // autre image de la créature qui le demande (Morphing : la forme prise)
}

const mod = (v: number, n: number): number => ((v % n) + n) % n

function fade(dst: Img, color: number, amount: number): void {
  const c = rgb555(color)
  const d = dst.rgba
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] += (c[k] - d[i + k]) * amount
}

function moveBackground(dst: Img, src: Img, x: number, y: number, alpha: number, wave: G4State['wave']): void {
  const d = dst.rgba
  const s = src.rgba
  for (let row = 0; row < dst.height; row++) {
    const shift = wave ? Math.round(wave.amplitude * Math.sin(((row + wave.phase) * Math.PI) / 180)) : 0
    const line = mod(row + y, src.height) * src.width
    let sx = mod(x + shift, src.width)
    for (let col = 0, at = row * dst.width * 4; col < dst.width; col++, at += 4) {
      const p = (line + sx) * 4
      const a = (s[p + 3] / 255) * alpha
      if (a) for (let k = 0; k < 3; k++) d[at + k] += (s[p + k] - d[at + k]) * a
      if (++sx === src.width) sx = 0
    }
  }
}

/** Décor, secoué de (dx, dy) : ses colonnes et lignes de bord sont répétées, sans bande vide. */
function reset(dst: Img, back: Img, dx = 0, dy = 0): void {
  if (!dx && !dy) return void dst.rgba.set(back.rgba)
  const { width: w, height: h } = dst
  dx = Math.round(dx)
  dy = Math.round(dy)
  for (let y = 0; y < h; y++) {
    const row = Math.max(0, Math.min(h - 1, y - dy)) * w * 4
    for (let x = 0; x < w; x++) {
      const from = row + Math.max(0, Math.min(w - 1, x - dx)) * 4
      for (let k = 0; k < 4; k++) dst.rgba[(y * w + x) * 4 + k] = back.rgba[from + k]
    }
  }
}

// Hauteur du dessin : l'image sans le vide sous les pieds.
function drawn(img: Img): number {
  let h = img.height
  while (h > 0 && !img.rgba.subarray((h - 1) * img.width * 4, h * img.width * 4).some((v, i) => i % 4 === 3 && v)) h--
  return h
}

function drawRows(img: Img, d: G4Mon['draw']): [number, number] | undefined {
  if (!d) return undefined
  const h = drawn(img)
  const n = Math.min(h, d.n)
  return d.kind === 'sink' ? [0, h - n] : d.kind === 'rise' ? [0, n] : [h - n, h]
}

// S'enfoncer et ressortir : l'image descend d'autant qu'elle est coupée, le bord reste au sol.
const drawShift = (img: Img, d: G4Mon['draw']): number => (!d || d.kind === 'sketch' ? 0 : d.kind === 'sink' ? Math.min(drawn(img), d.n) : drawn(img) - Math.min(drawn(img), d.n))

/** Dans la silhouette de la créature, le décor est lu décalé ligne par ligne. */
function warp(dst: Img, back: Img, mon: Img, cx: number, cy: number, m: NonNullable<G4Mon['mirage']>): void {
  const x0 = Math.round(cx - mon.width / 2)
  const y0 = Math.round(cy - mon.height / 2)
  for (let y = Math.max(0, y0); y < Math.min(dst.height, y0 + mon.height); y++) {
    const off = Math.round(m.amplitude * Math.sin(((y * 2 + m.phase) * Math.PI) / 180))
    for (let x = Math.max(0, x0); x < Math.min(dst.width, x0 + mon.width); x++) {
      if (!mon.rgba[((y - y0) * mon.width + x - x0) * 4 + 3]) continue
      const from = (y * back.width + Math.max(0, Math.min(back.width - 1, x + off))) * 4
      for (let k = 0; k < 3; k++) dst.rgba[(y * dst.width + x) * 4 + k] = back.rgba[from + k]
    }
  }
}

export function composeMove(dst: Img, st: G4State, bundle: G4Bundle, stage: G4Stage, particles = true): void {
  const { attacker, doubles } = bundle.request
  reset(dst, stage.back, st.shake.x, st.shake.y)
  const bg = st.bg && bundle.bgs[st.bg.id]
  if (st.bg && bg) moveBackground(dst, attacker & 1 ? (bg.enemy ?? bg.img) : bg.img, st.bg.x, st.bg.y, st.bg.alpha, st.wave)
  if (st.gray) for (let i = 0; i < dst.rgba.length; i += 4) dst.rgba.fill((dst.rgba[i] * 3 + dst.rgba[i + 1] * 6 + dst.rgba[i + 2]) / 10, i, i + 3)
  if (st.bgTint) fade(dst, st.bgTint.color, st.bgTint.amount)
  // du fond vers l'avant : adversaires, puis côté du joueur
  for (const i of doubles ? [1, 3, 0, 2] : [1, 0]) {
    const m = st.mons[i]
    const img = (m.other && stage.alt) || stage.mons[i]
    const at = stage.places[i]
    if (!img || !at) continue
    for (const g of st.ghosts) if (g.battler === i) stamp(dst, img, { x: at.x + g.x, y: at.y + g.y, alpha: g.alpha, sx: g.scale, sy: g.scale })
    if (!m.hidden && m.mirage) warp(dst, stage.back, img, at.x + m.x, at.y + m.y, m.mirage)
    if (!m.hidden) stamp(dst, img, { x: at.x + m.x, y: at.y + m.y + drawShift(img, m.draw), sx: m.sx, sy: m.sy, rot: m.rot, alpha: m.alpha, tint: m.tint, wave: m.wave, line: m.line, mosaic: m.mosaic, rows: drawRows(img, m.draw) })
    const o = st.overlay
    const pattern = o && o.battler === i ? bundle.overlays[o.id] : undefined
    if (o && pattern && !m.hidden) stampOverlay(dst, img, pattern, at.x + m.x, at.y + m.y, o.y, o.alpha)
  }
  for (const s of st.sprites) {
    const sheet = bundle.sheets[s.sheet]
    const cell = sheet?.cells[sheet.anims[s.anim]?.frames[s.frame]?.cell ?? 0]
    if (cell) stamp(dst, cell, { x: s.x + (cell.x + cell.width / 2) * s.sx, y: s.y + (cell.y + cell.height / 2) * s.sy, sx: s.sx, sy: s.sy, rot: s.rot, alpha: s.alpha })
  }
  if (particles) for (const p of st.particles) drawSystem(dst, p.sys, p.flip)
}

/** `side` : camp envoyé ou visé (0 ou 1). */
export function composeBall(dst: Img, st: G4BallState, data: G4BallData, stage: G4Stage, battler: number, particles = true): void {
  reset(dst, stage.back)
  for (const i of [3, 1, 0, 2]) {
    const img = stage.mons[i]
    const at = stage.places[i]
    if (!img || !at) continue
    if (i !== battler) stamp(dst, img, at)
    else if (!st.mon.hidden && st.mon.scale > 0)
      stamp(dst, img, { x: at.x, y: at.y + (st.mon.feet ? (img.height / 2) * (1 - st.mon.scale) : 0), sx: st.mon.scale, sy: st.mon.scale, tint: { color: data.color, amount: st.mon.white } })
  }
  const cell = data.sheet.cells[st.ball.cell]
  if (st.ball.visible && cell)
    stamp(dst, cell, { x: st.ball.x, y: st.ball.y + cell.y + cell.height / 2, rot: st.ball.rot, tint: st.ball.dark ? { color: 0, amount: st.ball.dark } : null })
  if (particles) for (const p of st.particles) drawSystem(dst, p.sys)
}

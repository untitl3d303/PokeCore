// Concours (Émeraude) : une image de l'écran (240 x 160) dessinée comme la console : fond du public, juge, monstre sur scène, interface
// (grille 32 x 64 + calque de cœurs, étoiles et symboles), rideau, puis sprites (curseurs de points, « tour suivant », applaudimètre, bulle du juge).
// Les images viennent de la ROM (contest-gfx.json) ; le texte est posé par l'écran (cases HTML).
import type { ContestGfx } from '@shared/contestGfxTypes'
import { BANK_BASE, CATEGORY_TILE, MAP_W, MOVE_HEARTS, PANEL_ROWS, POS, SELECT_SCROLL, TILE, slotY } from '@shared/contestLayout'
import { BLINK_FRAMES, type ContestView } from '@shared/contestShow'

export const SCREEN_W = 240
export const SCREEN_H = 160

export interface Icon {
  w: number
  h: number
  px: Uint8ClampedArray // RGBA
}

export interface ContestRes {
  tiles: Uint8Array // 4 bits : interface (256 tuiles) puis public
  pal: number[]
  audMap: Uint16Array
  ifMap: Uint16Array
  curtainMap: Uint16Array
  sheets: Record<keyof ContestGfx['sheets'], Uint8Array>
  pals: ContestGfx['pals']
  applause: Uint8Array[] // feuille de l'applaudimètre pour chaque niveau (0 à 5)
}

const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const words = (b64: string): Uint16Array => {
  const b = bytes(b64)
  return Uint16Array.from({ length: b.length >> 1 }, (_, i) => b[i * 2] | (b[i * 2 + 1] << 8))
}

export function buildContestRes(g: ContestGfx): ContestRes {
  const ifT = bytes(g.bg.ifTiles)
  const aud = bytes(g.bg.audTiles)
  const tiles = new Uint8Array(256 * 32 + aud.length)
  tiles.set(ifT, 0)
  tiles.set(aud, 256 * 32)
  const sheets = Object.fromEntries(Object.entries(g.sheets).map(([k, v]) => [k, bytes(v)])) as ContestRes['sheets']
  // applaudimètre : les cases 17 à 21 (haut) et 25 à 29 (bas) de la feuille sont remplacées par la case vide ou pleine
  const applause = Array.from({ length: 6 }, (_, level) => {
    const s = Uint8Array.from(sheets.applause)
    for (let i = 0; i < 5; i++) {
      const src = i < level ? 64 : 0
      s.set(sheets.meter.subarray(src, src + 32), (17 + i) * 32)
      s.set(sheets.meter.subarray(src + 32, src + 64), (25 + i) * 32)
    }
    return s
  })
  return { tiles, pal: g.bg.pal, audMap: words(g.bg.audMap), ifMap: words(g.bg.ifMap), curtainMap: words(g.bg.curtainMap), sheets, pals: g.pals, applause }
}

function put(out: Uint8ClampedArray, x: number, y: number, c555: number): void {
  if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) return
  const o = (y * SCREEN_W + x) * 4
  out[o] = Math.round(((c555 & 31) * 255) / 31)
  out[o + 1] = Math.round((((c555 >> 5) & 31) * 255) / 31)
  out[o + 2] = Math.round((((c555 >> 10) & 31) * 255) / 31)
  out[o + 3] = 255
}

// Les palettes 5 à 8 suivent le cadre : la palette du concurrent i est posée à la place de son rang
const bankOf = (bank: number, order: number[]): number => (bank >= BANK_BASE && bank < BANK_BASE + 4 ? BANK_BASE + order.indexOf(bank - BANK_BASE) : bank)

// Une grille de tuiles (largeur 32 cases, hauteur variable) avec défilement vertical ; la couleur 0 est transparente
function drawMap(out: Uint8ClampedArray, res: ContestRes, map: Uint16Array, scrollY: number, order: number[], height: number): void {
  for (let y = 0; y < SCREEN_H; y++) {
    const by = (y + scrollY) % (height * 8)
    const ty = by >> 3
    for (let x = 0; x < SCREEN_W; x++) {
      const e = map[ty * MAP_W + (x >> 3)]
      if (e === 0) continue
      const px = e & 0x400 ? 7 - (x & 7) : x & 7
      const py = e & 0x800 ? 7 - (by & 7) : by & 7
      const b = res.tiles[(e & 0x3ff) * 32 + py * 4 + (px >> 1)] ?? 0
      const ci = px & 1 ? b >> 4 : b & 15
      if (ci !== 0) put(out, x, y, res.pal[bankOf(e >> 12, order) * 16 + ci] ?? 0)
    }
  }
}

function drawSprite(out: Uint8ClampedArray, sheet: Uint8Array, pal: number[], tile: number, w: number, h: number, cx: number, cy: number): void {
  const x0 = Math.round(cx - w / 2)
  const y0 = Math.round(cy - h / 2)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = tile + (y >> 3) * (w >> 3) + (x >> 3)
      const b = sheet[t * 32 + (y & 7) * 4 + ((x & 7) >> 1)] ?? 0
      const ci = x & 1 ? b >> 4 : b & 15
      if (ci !== 0) put(out, x0 + x, y0 + y, pal[ci] ?? 0)
    }
}

function drawIcon(out: Uint8ClampedArray, ic: Icon, cx: number, cy: number): void {
  const x0 = Math.round(cx - ic.w / 2)
  const y0 = Math.round(cy - ic.h / 2)
  for (let y = 0; y < ic.h; y++)
    for (let x = 0; x < ic.w; x++) {
      const i = (y * ic.w + x) * 4
      const X = x0 + x
      const Y = y0 + y
      if (ic.px[i + 3] < 128 || X < 0 || Y < 0 || X >= SCREEN_W || Y >= SCREEN_H) continue
      const o = (Y * SCREEN_W + X) * 4
      out[o] = ic.px[i]
      out[o + 1] = ic.px[i + 1]
      out[o + 2] = ic.px[i + 2]
      out[o + 3] = 255
    }
}

const at = (x: number, y: number): number => y * MAP_W + x
const entry = (tile: number, bank: number): number => tile | (bank << 12)

// Calque 0 (cœurs, étoiles, symboles d'état sur les cadres ; image de la catégorie et cœurs de l'attaque pendant le choix)
export interface SelectInfo {
  category: number
  appeal: number // cœurs d'attrait de l'attaque pointée (0-8)
  jam: number // cœurs de brouillage
}

export function overlayMap(v: ContestView, sel: SelectInfo | null): Uint16Array {
  const m = new Uint16Array(MAP_W * 64)
  for (let who = 0; who < 4; who++) {
    const row = v.order[who] * PANEL_ROWS + 2
    const n = Math.abs(v.hearts[who])
    for (let i = 0; i < n; i++) m[at(POS.heartsX + (i % 8), row + (i >= 8 ? 1 : 0))] = entry(v.hearts[who] > 0 ? TILE.heartRed : TILE.heartBlack, BANK_BASE + who)
    for (let k = 0; k < v.stars[who]; k++) m[at(POS.starsX, row + k)] = entry(TILE.star, 2)
    const sym = v.status[who] === 1 ? TILE.statusWave : v.status[who] === 2 ? TILE.statusX : 0
    if (sym) for (let k = 0; k < 4; k++) m[at(POS.statusX + (k & 1), row + (k >> 1))] = entry(sym + (k & 1) + (k >> 1) * 16, 9)
  }
  if (sel) {
    const t0 = CATEGORY_TILE[sel.category] ?? CATEGORY_TILE[4]
    for (let i = 0; i < 5; i++) (m[at(11 + i, 31)] = entry(t0 + i, 4)), (m[at(11 + i, 32)] = entry(t0 + 16 + i, 4))
    for (let i = 0; i < MOVE_HEARTS; i++) {
      m[at(21 + i, 31)] = entry(i < sel.appeal ? TILE.heartRed : TILE.heartEmptyAppeal, BANK_BASE)
      m[at(21 + i, 32)] = entry(i < sel.jam ? TILE.heartBlack : TILE.heartEmptyJam, BANK_BASE)
    }
  }
  return m
}

// Fond 2 : la flèche de choix (2 x 2 tuiles qui se suivent) devant l'attaque pointée
function interfaceMap(res: ContestRes, v: ContestView): Uint16Array {
  const m = Uint16Array.from(res.ifMap)
  if (v.mode === 'select') for (let k = 0; k < 4; k++) m[at(k & 1, 31 + v.cursor * 2 + (k >> 1))] = TILE.arrow + k
  return m
}

// Oeil du juge : les 2 couleurs 6 et 7 de la palette du cadre se mélangent à un jaune pâle (31, 31, 18), comme le jeu
const mix = (c: number, k: number, level: number): number => {
  const a = (c >> k) & 31
  const t = k === 10 ? 18 : 31
  return Math.round(a + ((t - a) * level) / 16) << k
}
function eyePalette(res: ContestRes, v: ContestView): ContestRes {
  if (!v.eye.some((e) => e >= 0)) return res
  const pal = res.pal.slice()
  for (let who = 0; who < 4; who++) {
    if (v.eye[who] < 0) continue
    for (const i of [6, 7]) {
      const o = (BANK_BASE + who) * 16 + i
      const c = pal[o] ?? 0
      pal[o] = mix(c, 0, v.eye[who]) | mix(c, 5, v.eye[who]) | mix(c, 10, v.eye[who])
    }
  }
  return { ...res, pal }
}

// Clignotement du cadre du concurrent dont c'est le tour : un liseré clair qui s'élargit en s'effaçant
function blinkFrame(out: Uint8ClampedArray, v: ContestView): void {
  if (v.blinkT <= 0 || v.blink < 0) return
  const t = v.blinkT / BLINK_FRAMES
  const grow = Math.round((1 - t) * 6)
  const x0 = 146 - grow
  const x1 = 238 + grow
  const y0 = v.order[v.blink] * 40 + 1 - grow
  const y1 = v.order[v.blink] * 40 + 39 + grow
  for (let y = Math.max(0, y0); y <= Math.min(SCREEN_H - 1, y1); y++)
    for (let x = Math.max(0, x0); x <= Math.min(SCREEN_W - 1, x1); x++) {
      if (x > x0 + 1 && x < x1 - 1 && y > y0 + 1 && y < y1 - 1) continue
      const o = (y * SCREEN_W + x) * 4
      const a = 0.85 * t
      out[o] = out[o] + (255 - out[o]) * a
      out[o + 1] = out[o + 1] + (255 - out[o + 1]) * a
      out[o + 2] = out[o + 2] + (200 - out[o + 2]) * a
    }
}

export function drawContest(out: Uint8ClampedArray, v: ContestView, res0: ContestRes, mons: (Icon | null)[], sel: SelectInfo | null): void {
  const res = eyePalette(res0, v)
  for (let i = 0; i < SCREEN_W * SCREEN_H; i++) put(out, i % SCREEN_W, Math.floor(i / SCREEN_W), res.pal[0] ?? 0)
  drawMap(out, res, res.audMap, 0, v.order, 32)
  drawSprite(out, res.sheets.judge, res.pals.judge, 0, 64, 64, POS.judge[0], POS.judge[1])
  const mon = v.curMon >= 0 ? mons[v.curMon] : null
  if (mon) drawIcon(out, mon, POS.mon[0] + v.monX + v.monShake, POS.mon[1])
  const scroll = v.mode === 'select' ? SELECT_SCROLL : 0
  drawMap(out, res, interfaceMap(res, v), scroll, v.order, 64)
  drawMap(out, res, overlayMap(v, sel), scroll, v.order, 64)
  if (v.curtain < SELECT_SCROLL) drawMap(out, res, res.curtainMap, v.curtain, v.order, 32)
  // sprites
  for (let who = 0; who < 4; who++) {
    const p = v.order[who]
    if (v.sliderOn && !(v.mode === 'select' && p > 1)) drawSprite(out, res.sheets.heart, res.pals.symbols, 0, 8, 8, POS.sliderX + v.slider[who], slotY(p))
    if (v.nextTurn[who] >= 0 && v.mode !== 'select') {
      const sheet = Uint8Array.from(res.sheets.nextTurn)
      const src = v.nextTurn[who] >= 4 ? res.sheets.random : res.sheets.numbers.subarray(v.nextTurn[who] * 32, v.nextTurn[who] * 32 + 32)
      sheet.set(src, 6 * 32)
      drawSprite(out, sheet, res.pals.misc, 0, 32, 8, POS.nextTurnX - 12, slotY(p))
      drawSprite(out, sheet, res.pals.misc, 4, 32, 8, POS.nextTurnX + 20, slotY(p))
    }
  }
  if (v.applauseShown) drawSprite(out, res.applause[Math.max(0, Math.min(5, v.applause))], res.pals.misc, 0, 64, 32, POS.applause[0] + v.applauseX, POS.applause[1])
  if (v.bubble >= 0) drawSprite(out, res.sheets.symbols, res.pals.symbols, v.bubble * 4, 16, 16, POS.bubble[0], POS.bubble[1])
  blinkFrame(out, v)
}

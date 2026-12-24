// Dessin des écrans du Dôme de Combat (240 x 160, RGBA) à partir des images de la ROM : tableau du tournoi (fond, tracés des
// victoires allumés, noms, boutons) et fond des fiches. Sert à l'écran du jeu et aux tests (PNG).
import { fontCode, type FontData } from './battleUi'

export const DOME_W = 240
export const DOME_H = 160

export interface DomeGfx {
  treeTiles: Uint8Array
  treeMap: Uint8Array
  cardTiles: Uint8Array
  cardMap: Uint8Array
  cardBg: Uint8Array
  buttons: Uint8Array
  pal: Uint8Array
  buttonPal: Uint8Array
  matchPal: Uint8Array
}
type Rgb = [number, number, number]
const colors = (pal: Uint8Array): Rgb[] =>
  Array.from({ length: pal.length >> 1 }, (_, i) => {
    const v = pal[i * 2] | (pal[i * 2 + 1] << 8)
    return [(v & 31) << 3, ((v >> 5) & 31) << 3, ((v >> 10) & 31) << 3] as Rgb
  })

const put = (out: Uint8ClampedArray, x: number, y: number, c: Rgb): void => {
  if (x < 0 || y < 0 || x >= DOME_W || y >= DOME_H) return
  const k = (y * DOME_W + x) * 4
  out[k] = c[0]
  out[k + 1] = c[1]
  out[k + 2] = c[2]
  out[k + 3] = 255
}
// Tuile 4 bits : 32 octets ; la couleur 0 est transparente
function tile(out: Uint8ClampedArray, tiles: Uint8Array, pal: Rgb[], entry: number, x: number, y: number): void {
  const at = (entry & 0x3ff) * 32
  const bank = (entry >> 12) * 16
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 8; i++) {
      const sx = entry & 0x400 ? 7 - i : i
      const sy = entry & 0x800 ? 7 - j : j
      const v = (tiles[at + sy * 4 + (sx >> 1)] >> (sx & 1 ? 4 : 0)) & 15
      if (v && pal[bank + v]) put(out, x + i, y + j, pal[bank + v])
    }
  }
}
// Fond de 32 tuiles de large
export function drawMap(out: Uint8ClampedArray, tiles: Uint8Array, map: Uint8Array, pal: Uint8Array | Rgb[]): void {
  const p = pal instanceof Uint8Array ? colors(pal) : pal
  for (let ty = 0; ty < 20; ty++) for (let tx = 0; tx < 30; tx++) tile(out, tiles, p, map[(ty * 32 + tx) * 2] | (map[(ty * 32 + tx) * 2 + 1] << 8), tx * 8, ty * 8)
}
// Sprite de `w` x `h` tuiles rangées à la suite
export function drawSprite(out: Uint8ClampedArray, tiles: Uint8Array, pal: Uint8Array, first: number, w: number, h: number, x: number, y: number): void {
  const p = colors(pal)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) tile(out, tiles, p, first + j * w + i, x + i * 8, y + j * 8)
}

// « ᵉʳ » et « ʳᵉ » sont un seul signe de la police du jeu
const glyphCodes = (font: FontData, text: string): number[] => (text.match(/ᵉʳ|ʳᵉ|[^]/gu) ?? []).map((c) => (c === 'ᵉʳ' ? 0x2c : c === 'ʳᵉ' ? 0xa0 : fontCode(font, c)))
export const textWidth = (font: FontData, text: string): number => glyphCodes(font, text).reduce((a, code) => a + (font.widths[code] ?? 6), 0)
export function drawText(out: Uint8ClampedArray, font: FontData, text: string, x: number, y: number, ink: Rgb, shadow: Rgb): void {
  let cx = x
  for (const code of glyphCodes(font, text)) {
    const g = font.glyphs[code]
    const w = font.widths[code] ?? 6
    if (g) {
      const cols = g.length / 16
      for (let j = 0; j < 16; j++) for (let i = 0; i < Math.min(cols, w); i++) {
        const v = g[j * cols + i]
        if (v === '1') put(out, cx + i, y + j, ink)
        else if (v === '2') put(out, cx + i, y + j, shadow)
      }
    }
    cx += w
  }
}

export const INK: Rgb = [248, 248, 248]
export const SHADOW: Rgb = [72, 72, 88]
const PLAYER_INK: Rgb = [248, 232, 160]
const PLAYER_SHADOW: Rgb = [208, 56, 40]
const OUT_INK: Rgb = [128, 128, 136]

export interface TreeInput {
  title: string
  names: string[] // par tête de série
  seats: number[][] // par tête de série : [colonne, ordonnée]
  buttons: number[][] // 16 dresseurs puis 15 matchs
  lines: { x: number; y: number; tile: number }[][][]
  reached: number[] // tours gagnés à allumer
  out: boolean[] // noms grisés
  player: number
  cursor: number // bouton choisi (-1 : aucun bouton, tableau en lecture seule)
}

export function renderTree(g: DomeGfx, font: FontData | null, t: TreeInput): Uint8ClampedArray {
  const out = new Uint8ClampedArray(DOME_W * DOME_H * 4)
  const pal = colors(g.pal)
  const back = pal[0] ?? [0, 0, 0]
  for (let y = 0; y < DOME_H; y++) for (let x = 0; x < DOME_W; x++) put(out, x, y, back)
  const map = g.treeMap.slice()
  t.reached.forEach((n, seed) => {
    for (let r = 0; r < n; r++) {
      for (const l of t.lines[seed]?.[r] ?? []) {
        const k = (l.y * 32 + l.x) * 2
        map[k] = l.tile & 255
        map[k + 1] = l.tile >> 8
      }
    }
  })
  drawMap(out, g.treeTiles, map, pal)
  if (font) {
    drawText(out, font, t.title, 64 + Math.max(0, (112 - textWidth(font, t.title)) >> 1), 9, INK, SHADOW)
    t.names.forEach((name, seed) => {
      const [col, y] = t.seats[seed] ?? [0, 0]
      const x = col === 0 ? Math.max(0, 61 - textWidth(font, name)) : 22 * 8 + 3
      const me = seed === t.player
      drawText(out, font, name, x, 24 + y, me ? PLAYER_INK : t.out[seed] ? OUT_INK : INK, me ? PLAYER_SHADOW : SHADOW)
    })
  }
  if (t.cursor >= 0) t.buttons.forEach(([x, y], i) => drawSprite(out, g.buttons, g.buttonPal, i === t.cursor ? 24 : 20, 2, 2, x - 8, y - 8))
  return out
}

// Fond d'une fiche : motif puis cadre (la fiche de match a sa propre couleur de fond)
export function renderCard(g: DomeGfx, match: boolean): Uint8ClampedArray {
  const out = new Uint8ClampedArray(DOME_W * DOME_H * 4)
  const pal = colors(g.pal)
  if (match) colors(g.matchPal).slice(0, 16).forEach((c, i) => (pal[5 * 16 + i] = c))
  const back = pal[0] ?? [0, 0, 0]
  for (let y = 0; y < DOME_H; y++) for (let x = 0; x < DOME_W; x++) put(out, x, y, back)
  drawMap(out, g.cardTiles, g.cardBg, pal)
  // la carte des fiches fait 4 écrans : la fiche de match est le 1er, celle d'un dresseur le 3e à partir de sa 9e ligne
  const at = match ? 0 : 0x1000 + 8 * 64
  drawMap(out, g.cardTiles, g.cardMap.subarray(at, at + 20 * 64), pal)
  return out
}

export interface CardTrainer {
  name: string
  cls: string
  mons: { name: string }[]
  texts: string[] // potentiel, style, statistiques
}
export interface CardMatch {
  title: string
  names: string[] // les deux dresseurs ('' : pas encore connu)
  lost: boolean[]
  text: string
}
const centered = (out: Uint8ClampedArray, font: FontData, text: string, x: number, width: number, y: number, ink: Rgb = INK, shadow: Rgb = SHADOW): void =>
  drawText(out, font, text, x + Math.max(0, (width - textWidth(font, text)) >> 1), y, ink, shadow)

// Fiche d'un dresseur : nom, noms de ses 3 monstres, puis potentiel, style et statistiques (images et icônes : posées par l'écran)
export function renderTrainerCard(g: DomeGfx, font: FontData | null, t: CardTrainer): Uint8ClampedArray {
  const out = renderCard(g, false)
  if (!font) return out
  drawText(out, font, `${t.cls} ${t.name}`.trim(), 34, 17, INK, SHADOW)
  const at = [[128, 40], [152, 56], [128, 80]]
  t.mons.forEach((m, i) => drawText(out, font, m.name, at[i]?.[0] ?? 128, at[i]?.[1] ?? 80, INK, SHADOW))
  t.texts.forEach((line, i) => drawText(out, font, line, 18, [100, 116, 132][i] ?? 132, INK, SHADOW))
  return out
}
// Fiche d'un match : numéro, les deux noms (grisé : perdant), texte du résultat
export function renderMatchCard(g: DomeGfx, font: FontData | null, m: CardMatch): Uint8ClampedArray {
  const out = renderCard(g, true)
  if (!font) return out
  centered(out, font, m.title, 40, 184, 17)
  m.names.forEach((name, i) => centered(out, font, name, i ? 152 : 16, 72, 40, m.lost[i] ? OUT_INK : INK))
  m.text.split('\n').forEach((line, k) => drawText(out, font, line, 18, 130 + k * 14, INK, SHADOW))
  return out
}

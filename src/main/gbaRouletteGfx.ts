// Images de la roulette lues dans la ROM : le code de l'écran tourne à l'émulateur (gbaRouletteCode) et chaque appel
// hors de sa grappe est noté :
// - palette des fonds : (source, couleur 0, 14 palettes) ; tuiles : appels (n° de fond, données LZ) de même cible pour les
//   fonds 1 (grille, 4 bits) et 2 (roue, 8 bits) ; carte de la roue : (fond 2, LZ de 1024 octets) d'une autre cible ;
// - carte de la grille : décompressée par le code dans le tas, recopiée dans la carte du fond 1 (tampon donné par l'appel
//   qui associe le fond 1 à un tampon) ; son rectangle (x, y, largeur, hauteur) est retrouvé en comparant les deux ;
// - couleurs de fond des 2 tables : 3 demi-mots [a, b, a] cités par le code (fond rouge / vert).
// Petites constantes inline : voir gbaRouletteRules (règles) ; ici le décalage des sprites (-60, 0) retrouvé dans la RAM après
// l'exécution, et le centre de la roue (boîte des pixels peints de l'image).
import type { RouletteMeta } from '@shared/rouletteTypes'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { SCREEN_H, SCREEN_W, drawBg, isData, isRom, setColor } from './gbaSpriteKit'
import { lzBytes, readRouletteCode, readRouletteTexts, runRouletteSetup, type RouletteRun } from './gbaRouletteCode'
import { readRouletteRules } from './gbaRouletteRules'
import { readSheets, readSprites } from './gbaRouletteSprites'

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
const isLz = (r: Reader, p: number): boolean => isRom(r, p) && r.u8(r.off(p)) === 0x10

// Fond 256 couleurs en mode affine : carte 32 x 32 octets (n° de tuile), tuiles de 64 octets.
function drawBg8(tiles: Uint8Array, map: Uint8Array, pal: number[]): Buffer {
  const out = Buffer.alloc(256 * 256 * 4)
  for (let t = 0; t < 1024; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const ci = tiles[map[t] * 64 + y * 8 + x] ?? 0
        if (ci !== 0) setColor(out, (((t >> 5) * 8 + y) * 256 + (t & 31) * 8 + x) * 4, pal[ci] ?? 0)
      }
  return out
}

// Rectangle de la carte du fond où le code a recopié la carte de la grille : (x, y, largeur, hauteur).
function locateRect(map: number[], g: number[]): { x: number; y: number; w: number; h: number } | null {
  let best: { x: number; y: number; w: number; h: number } | null = null
  for (let w = 32; w >= 4; w--)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x + w <= 32; x++) {
        let h = 0
        while (y + h < 32 && (h + 1) * w <= g.length && Array.from({ length: w }, (_, k) => map[(y + h) * 32 + x + k] === g[h * w + k]).every(Boolean) && g.slice(h * w, h * w + w).some((v) => v !== 0)) h++
        if (h >= 2 && w * h >= 100 && (!best || w * h > best.w * best.h)) best = { x, y, w, h }
      }
  return best
}

// Décalage des sprites (gSpriteCoordOffsetX / Y, demi-mots côte à côte) : le code y écrit -60 puis 0 ; seul demi-mot de ce
// genre dans la RAM après l'exécution (constante inline -60 : valeur cherchée, non lue d'une table).
function coordOffset(run: RouletteRun): { x: number; y: number } | null {
  const hits: number[] = []
  for (let a = 0x02000000; a < 0x02040000; a += 2) if (run.mem.r16(a) === 0xffc4 && run.mem.r16(a + 2) === 0) hits.push(a)
  return hits.length === 1 ? { x: -60, y: 0 } : null
}

// Fond de l'image de la roue = couleur la plus fréquente (hors 0) : le code y écrit la couleur de la table (rouge / vert) ;
// centre de la roue (point autour duquel le code la fait tourner) = centre de la boîte des pixels du disque (ni 0, ni fond).
function wheelInfo(tiles: Uint8Array, map: Uint8Array): { bgIndex: number; center: { x: number; y: number } } {
  const idx = new Uint8Array(256 * 256)
  for (let t = 0; t < 1024; t++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) idx[((t >> 5) * 8 + y) * 256 + (t & 31) * 8 + x] = tiles[map[t] * 64 + y * 8 + x] ?? 0
  const count = new Array<number>(256).fill(0)
  for (const v of idx) if (v) count[v]++
  const bgIndex = count.indexOf(Math.max(...count))
  let [x0, y0, x1, y1] = [256, 256, 0, 0]
  for (let i = 0; i < idx.length; i++)
    if (idx[i] && idx[i] !== bgIndex) {
      const [x, y] = [i & 255, i >> 8]
      ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
    }
  return { bgIndex, center: { x: (x0 + x1 + 1) >> 1, y: (y0 + y1 + 1) >> 1 } }
}

export function extractRoulette(r: Reader): { meta: RouletteMeta; files: { name: string; data: Buffer }[] } | null {
  const code = readRouletteCode(r)
  const layout = code ? readRouletteRules(r, code.cluster) : null
  const texts = code ? readRouletteTexts(r, code) : null
  const run = code ? runRouletteSetup(r, code) : null
  if (!code || !layout || !texts || !run || !run.grid) return null
  const { recs } = run
  // palette des fonds
  const palRec = recs.find((k) => isData(r, k.a[0]) && k.a[1] === 0 && k.a[2] === 0x1c0)
  if (!palRec) return null
  const bgPal: number[] = Array(256).fill(0)
  for (let i = 0; i < 0xe0; i++) bgPal[i] = r.u16(r.off(palRec.a[0]) + i * 2) & 0x7fff
  // couleurs de fond des 2 tables : [a, b, a] cité par le code
  let tableColors: number[] | null = null
  for (const p of code.cluster.data) {
    const h = [0, 1, 2].map((i) => r.u16(r.off(p) + i * 2))
    if (h[0] === h[2] && h[0] !== h[1] && h.every((v) => v < 0x8000 && (v & 31) > 0 && ((v >> 5) & 31) > 0 && (v >> 10) > 0) && !isLz(r, p)) tableColors ??= [h[0], h[1]]
  }
  if (!tableColors) return null
  // tuiles et cartes
  const lz = recs.filter((k) => (k.a[0] === 1 || k.a[0] === 2) && isLz(r, k.a[1]))
  const sizeOf = (k: (typeof lz)[number]): number => r.u32(r.off(k.a[1])) >>> 8
  const mapRec = lz.find((k) => k.a[0] === 2 && sizeOf(k) === 1024)
  const tileRecs = lz.filter((k) => k !== mapRec && (!mapRec || k.target !== mapRec.target))
  const menuTiles = tileRecs.find((k) => k.a[0] === 1)
  const wheelTiles = tileRecs.find((k) => k.a[0] === 2)
  if (!mapRec || !menuTiles || !wheelTiles) return null
  const wheelMap = lzBytes(r, mapRec.a[1])
  const wheelGfx = lzBytes(r, wheelTiles.a[1])
  const menuGfx = lzBytes(r, menuTiles.a[1])
  // carte du fond 1 : tampon associé au fond 1 (3 appels de même cible : fonds 0, 1, 2 -> tampons de la structure)
  const bufRecs = recs.filter((k) => k.a[0] <= 2 && k.a[1] >>> 24 === 2 && recs.filter((o) => o.target === k.target && o.a[0] <= 2 && o.a[1] >>> 24 === 2).length === 3)
  const buf1 = bufRecs.find((k) => k.a[0] === 1)
  if (!buf1) return null
  const map1 = Array.from({ length: 0x400 }, (_, i) => run.mem.r16(buf1.a[1] + i * 2))
  const gw = Array.from({ length: run.grid.size >> 1 }, (_, i) => run.mem.r16(run.grid!.ptr + i * 2))
  const rect = locateRect(map1, gw)
  if (!rect) return null
  const map1Bytes = new Uint8Array(0x800)
  map1.forEach((v, i) => ((map1Bytes[i * 2] = v & 255), (map1Bytes[i * 2 + 1] = v >> 8)))
  const off = coordOffset(run)
  const sh = readSheets(r, run)
  const sp = sh ? readSprites(r, run, sh) : null
  if (!off || !sh || !sp) return null
  const wheelSprite = sp.sprites.find((s) => sp.templates[s.tpl].role === 'wheelCenter')
  if (!wheelSprite) return null

  const files: { name: string; data: Buffer }[] = []
  const png = (name: string, w: number, h: number, px: Buffer): void => void files.push({ name, data: encodePngRgba(w, h, px) })
  const wi = wheelInfo(wheelGfx, wheelMap)
  bgPal[0] = tableColors[0]
  bgPal[wi.bgIndex] = tableColors[0] // table de gauche (fond rouge) : couleur 0 et couleur de fond de la roue
  const wheelPx = drawBg8(wheelGfx, wheelMap, bgPal)
  png('roulette-wheel.png', 256, 256, wheelPx)
  png('roulette-grid.png', SCREEN_W, SCREEN_H, drawBg(menuGfx, map1Bytes, bgPal, true))
  png('roulette-sprites.png', sp.atlas!.w, sp.atlas!.h, sp.atlas!.rgba)
  const meta: RouletteMeta = {
    rules: layout.rules,
    texts,
    textBox: layout.textBox,
    bgPriority: layout.bgPriority,
    bgPal,
    tableColors,
    tableColorSlots: [0, wi.bgIndex],
    wheel: { tiles: b64(wheelGfx), map: b64(wheelMap), center: wi.center, screen: { x: wheelSprite.x + off.x, y: wheelSprite.y + off.y } },
    grid: { tiles: b64(menuGfx), map: b64(map1Bytes), tilemap: b64(Uint8Array.from(gw.flatMap((v) => [v & 255, v >> 8]))), selectionOrigin: rect },
    spritePal: Object.fromEntries(sh.palettes),
    palOrder: sh.palOrder,
    sheets: Object.fromEntries([...sh.sheets].map(([t, d]) => [t, b64(d)])),
    templates: sp.templates,
    sprites: sp.sprites,
    coordOffset: off
  }
  return { meta, files }
}

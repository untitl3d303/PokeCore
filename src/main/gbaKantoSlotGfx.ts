// Images de la machine à sous de Rouge Feu / Vert Feuille :
// - fond, grille, palettes et fiche des gains = arguments constants de la tâche d'écran « préparation » ;
// - feuilles et palettes de sprites, gabarits, cases des lignes et des boutons, déformation des rouleaux = tables citées
//   par la grappe de code, reconnues à leur forme ;
// - places des sprites : les 3 fonctions qui les créent sont exécutées à l'émulateur, CreateSprite noté.
import { inCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls, type ThumbCall } from '@shared/romScan'
import { Cpu, Memory } from '@shared/thumb'
import type { AnimFrame, KantoSlotGfx, KantoSlotMeta, KantoSlotPayload } from '@shared/kantoSlotTypes'
import type { Reader } from './gbaMaps'
import { decompressLz77 } from '@shared/lz77'
import { encodePngRgba } from './pngRgba'
import { SCREEN_H, SCREEN_W, colors, drawBg, drawSprite, isData, isRom, readTemplate } from './gbaSpriteKit'
import { bytesAt, halvesAt, readKantoMachines, readKantoSlotCode, type KantoSlotCode } from './gbaKantoSlot'

const lzSize = (r: Reader, p: number): number => (r.rom[r.off(p)] === 0x10 ? r.u32(r.off(p)) >>> 8 : 0)
const palettes = (r: Reader, ptr: number, n: number): number[] => Array.from({ length: n }, (_, i) => colors(r, ptr + i * 32)).flat()

interface Init {
  tiles: Uint8Array
  buttons: Uint8Array
  map: Uint8Array
  helpTiles: Uint8Array
  helpMap: Uint8Array
  pal: number[] // 16 palettes du fond telles que la préparation les laisse (0..9)
  matchPal: number
  backdrop: number
}

function readInit(r: Reader, task: number): Init | null {
  const calls = thumbCalls(r.rom, task & ~1, 300).calls
  // LoadPalette(source, 1re couleur, octets)
  const isPal = (k: ThumbCall): boolean => isData(r, k.args[0]) && k.args[1] !== null && k.args[1] <= 0x100 && [0x20, 0x60, 0xa0].includes(k.args[2] ?? 0)
  const loads = calls.filter(isPal)
  const base = loads.find((k) => k.args[1] === 0 && k.args[2] === 0xa0)
  const match = loads.find((k) => k.args[1] === 0x50)
  const help = loads.find((k) => k.args[1] === 0x70)
  if (!base || !match || !help) return null
  // données compressées chargées sur les fonds 2 (meuble) et 1 (fiche des gains)
  const packed = (bg: number): { target: number; p: number }[] =>
    calls.filter((k) => k.args[0] === bg && isData(r, k.args[1]) && lzSize(r, k.args[1]) > 0).map((k) => ({ target: k.target, p: k.args[1]! }))
  const [on2, on1] = [packed(2), packed(1)]
  const decompress = [...on2].sort((a, b) => lzSize(r, b.p) - lzSize(r, a.p))[0]?.target
  const [tiles, buttons] = on2.filter((x) => x.target === decompress)
  const map = on2.find((x) => x.target !== decompress)
  if (!tiles || !buttons || !map || on1.length < 2) return null
  const unpack = (p: number): Uint8Array => Uint8Array.from(decompressLz77(r.rom, r.off(p)))
  const pal: number[] = Array(256).fill(0)
  for (const k of loads) palettes(r, k.args[0]!, k.args[2]! / 32).forEach((c, i) => (pal[k.args[1]! + i] = c))
  // couleur derrière les rouleaux : constante du code (blanc bleuté)
  const backdrop = romLiterals(r.rom, task & ~1, 300).find((v) => v >= 0x4000 && v < 0x8000) ?? 0x7fff
  return {
    tiles: unpack(tiles.p), buttons: unpack(buttons.p), map: unpack(map.p), helpTiles: unpack(on1[0].p), helpMap: unpack(on1[1].p),
    pal, matchPal: match.args[0]!, backdrop
  }
}

// --- tables citées par la grappe ---
function sheets(r: Reader, data: number[]): number[] | null {
  const want = [0xe00, 0xc00, 0x280]
  const t = data.find((p) => want.every((size, i) => isData(r, r.u32(r.off(p) + i * 8)) && r.u16(r.off(p) + i * 8 + 4) === size && r.u16(r.off(p) + i * 8 + 6) === i))
  return t === undefined ? null : want.map((_, i) => r.u32(r.off(t) + i * 8))
}

function spritePalettes(r: Reader, data: number[]): number[] | null {
  const t = data.find((p) => Array.from({ length: 7 }, (_, i) => i).every((i) => isData(r, r.u32(r.off(p) + i * 8)) && r.u16(r.off(p) + i * 8 + 4) === i) && r.u32(r.off(p) + 56) === 0)
  return t === undefined ? null : Array.from({ length: 7 }, (_, i) => r.u32(r.off(t) + i * 8))
}

const lineLists = (r: Reader, data: number[]): number[][] | null => {
  const t = data.find((p) => [0, 1, 2, 3, 4].every((i) => {
    const n = r.u32(r.off(p) + i * 8 + 4)
    const list = r.u32(r.off(p) + i * 8)
    return isData(r, list) && n >= 8 && n <= 40 && halvesAt(r, list, n).every((c) => c < 0x280)
  }))
  return t === undefined ? null : [0, 1, 2, 3, 4].map((i) => halvesAt(r, r.u32(r.off(t) + i * 8), r.u32(r.off(t) + i * 8 + 4)))
}

const buttonCells = (r: Reader, data: number[]): number[][] | null => {
  const t = data.find((p) => {
    const v = halvesAt(r, p, 12)
    return [0, 4, 8].every((i) => v[i] > 32 && v[i] < 0x260 && v[i + 1] === v[i] + 1 && v[i + 2] === v[i] + 32 && v[i + 3] === v[i] + 33)
  })
  return t === undefined ? null : [0, 4, 8].map((i) => halvesAt(r, t + i * 2, 4))
}

// Images d'une animation de gabarit (ANIMCMD_FRAME jusqu'à la fin ou au saut), en numéros d'image de `tiles` tuiles.
function anims(r: Reader, template: number, n: number, tiles: number): AnimFrame[][] {
  const table = r.u32(r.off(template) + 8)
  return Array.from({ length: n }, (_, i) => {
    const out: AnimFrame[] = []
    for (let o = r.off(r.u32(r.off(table) + i * 4)); out.length < 16; o += 4) {
      const v = r.u16(o)
      if (v >= 0xfffd) break
      out.push({ frame: v / tiles, dur: r.u16(o + 2) & 0x3f })
    }
    return out
  })
}

// CreateSprite(gabarit, x, y) notés pendant l'exécution des fonctions qui citent ce gabarit.
function places(r: Reader, code: KantoSlotCode, template: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (const f of code.cluster.funcs) {
    if (!romLiterals(r.rom, f, 60).includes(template)) continue
    const cpu = new Cpu(new Memory(r.rom))
    cpu.hook = (addr, c) => {
      if (inCluster(code.cluster, addr)) return false
      if (c.r[0] >>> 0 === template) out.push({ x: c.r[1] << 16 >> 16, y: c.r[2] << 16 >> 16 })
      c.r[0] = 0
      return true
    }
    cpu.call(f | 1, [], 100000)
  }
  return out
}

const uniq = (v: number[]): number[] => [...new Set(v)].sort((a, b) => a - b)

export function readKantoSlotGfx(r: Reader, code: KantoSlotCode): { gfx: KantoSlotGfx; images: KantoSlotPayload['images'] } | null {
  const data = [...code.cluster.data].filter((p) => isData(r, p)).sort((a, b) => a - b)
  const init = readInit(r, code.tasks[0])
  const sheet = sheets(r, data)
  const pals = spritePalettes(r, data)
  const lineCells = lineLists(r, data)
  const buttons = buttonCells(r, data)
  if (!init || !sheet || !pals || !lineCells || !buttons) return null
  const iconPals = data.map((p) => halvesAt(r, p, 7)).find((v) => v.every((x) => x <= 4) && new Set(v).size >= 3)
  const squeeze = data.map((p) => halvesAt(r, p, 96)).find((v) => v[0] > 0x100 && v.every((x) => x >= 0x100 && x <= 0x140))
  const shade = data.map((p) => bytesAt(r, p, 96)).find((v) => v[0] === 0x10 && v.every((x) => x <= 16) && v.includes(0))
  const templates = [0, 1, 2].map((tag) => data.find((p) => {
    const t = readTemplate(r, p)
    return t?.tileTag === tag && t.palTag >= 0 && t.palTag <= 6 && isRom(r, t.callback)
  }))
  if (!iconPals || !squeeze || !shade || templates.some((t) => t === undefined)) return null
  const [icons, fairy, digits] = templates as number[]
  const [reelAt, fairyAt, digitAt] = [places(r, code, icons), places(r, code, fairy), places(r, code, digits)]
  if (reelAt.length !== 15 || fairyAt.length !== 2 || digitAt.length !== 8) return null

  const png = (w: number, h: number, px: Buffer): string => `data:image/png;base64,${encodePngRgba(w, h, px).toString('base64')}`
  const strip = (packed: number, n: number, w: number, h: number, pal: (i: number) => number[]): string => {
    const src = decompressLz77(r.rom, r.off(packed))
    const out = Buffer.alloc(n * w * h * 4)
    for (let i = 0; i < n; i++) drawSprite(out, n * w, i * w, src, (i * w * h) / 64, w, h, pal(i))
    return png(n * w, h, out)
  }
  // bande des 7 symboles : image d'animation i du gabarit, palette de la table du jeu
  const iconAnims = anims(r, icons, 7, 16)
  const iconSrc = decompressLz77(r.rom, r.off(sheet[0]))
  const symbols = Buffer.alloc(7 * 32 * 32 * 4)
  for (let i = 0; i < 7; i++) drawSprite(symbols, 7 * 32, i * 32, iconSrc, (iconAnims[i][0]?.frame ?? i) * 16, 32, 32, colors(r, pals[iconPals[i]]))
  const fairyPal = colors(r, pals[r.u16(r.off(fairy) + 2)])
  const digitPal = colors(r, pals[r.u16(r.off(digits) + 2)])
  const images = {
    symbols: png(7 * 32, 32, symbols),
    digits: strip(sheet[2], 10, 8, 16, () => digitPal),
    fairy: strip(sheet[1], 6, 32, 32, () => fairyPal),
    help: png(SCREEN_W, SCREEN_H, drawBg(init.helpTiles, init.helpMap, init.pal, true))
  }

  const tiles = new Uint8Array(0xc0 * 32 + init.buttons.length)
  tiles.set(init.tiles.subarray(0, 0xc0 * 32))
  tiles.set(init.buttons, 0xc0 * 32)
  const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
  const gfx: KantoSlotGfx = {
    tiles: b64(tiles),
    map: b64(init.map),
    pal: init.pal.slice(0, 0x70),
    lights: [0, 1, 2].map((i) => colors(r, init.matchPal + 32 + i * 32)),
    backdrop: init.backdrop,
    lineCells,
    buttons,
    squeeze,
    shade,
    reelX: uniq(reelAt.map((p) => p.x)),
    reelY: uniq(reelAt.map((p) => p.y)),
    credit: digitAt.filter((_, i) => i % 2 === 0).map((p) => p.x),
    payout: digitAt.filter((_, i) => i % 2 === 1).map((p) => p.x),
    digitY: digitAt[0].y,
    fairies: fairyAt,
    fairyAnims: anims(r, fairy, 4, 16)
  }
  return { gfx, images }
}

// Tout ce qu'il faut à l'écran (le nombre de jetons vient de la sauvegarde).
export function extractKantoSlot(r: Reader): { meta: KantoSlotMeta; images: KantoSlotPayload['images'] } | null {
  const code = readKantoSlotCode(r)
  const machines = code ? readKantoMachines(r) : null
  const g = code && machines ? readKantoSlotGfx(r, code) : null
  if (!code || !machines || !g) return null
  return { meta: { rules: code.rules, machines, se: code.se, texts: code.texts, gfx: g.gfx }, images: g.images }
}

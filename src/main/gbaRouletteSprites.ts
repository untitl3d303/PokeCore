// Sprites de la roulette lus dans la ROM : palettes (liste {données, étiquette}), feuilles (listes chargées par le code, notées
// pendant son exécution à l'émulateur : gbaRouletteCode), gabarits (SpriteTemplate, 24 octets) retrouvés par leur forme dans
// la zone de données qui suit la liste des palettes, séquences d'images (commandes d'animation) et création des sprites.
// Les gabarits sont dans la ROM dans l'ordre du fichier du jeu : leur rôle = leur rang (35, contrôlé).
import { ROULETTE_TEMPLATE_ROLES, type RouletteAnimFrame, type RouletteSprite, type RouletteTemplate } from '@shared/rouletteTypes'
import type { Reader } from './gbaMaps'
import { drawSprite, isRom, SIZES, SIZES_H } from './gbaSpriteKit'
import { lzBytes, type RouletteRun } from './gbaRouletteCode'

export interface SheetData {
  palettes: Map<number, number[]> // étiquette -> 16 couleurs
  palOrder: number[]
  listAt: number // liste des palettes (adresse ROM)
  sheets: Map<number, Uint8Array> // étiquette -> tuiles 4 bits
}

const color16 = (r: Reader, ptr: number): number[] => Array.from({ length: 16 }, (_, i) => r.u16(r.off(ptr) + i * 2) & 0x7fff)

export function readSheets(r: Reader, run: RouletteRun): SheetData | null {
  const palettes = new Map<number, number[]>()
  const palOrder: number[] = []
  let listAt = 0
  for (const k of run.recs) {
    if (!isRom(r, k.a[0]) || palOrder.length) continue
    const o = r.off(k.a[0])
    const list: { data: number; tag: number }[] = []
    for (let q = o; list.length < 24 && isRom(r, r.u32(q)); q += 8) list.push({ data: r.u32(q), tag: r.u16(q + 4) })
    if (list.length >= 8 && new Set(list.map((e) => e.tag)).size === list.length && list.every((e) => e.tag > 0 && e.tag < 0x20 && (e.data & 1) === 0)) {
      listAt = k.a[0]
      for (const e of list) (palettes.set(e.tag, color16(r, e.data)), palOrder.push(e.tag))
    }
  }
  if (!palOrder.length) return null
  const sheets = new Map<number, Uint8Array>()
  for (const k of run.recs) {
    if (k.sheet) sheets.set(k.sheet.tag, k.sheet.data) // LoadSpriteSheet : données déjà décompressées par le code
    else if (isRom(r, k.a[0]) && isRom(r, r.u32(r.off(k.a[0]))) && r.u8(r.off(r.u32(r.off(k.a[0])))) === 0x10) {
      // LoadCompressedSpriteSheet({données LZ, taille, étiquette})
      const [data, size, tag] = [r.u32(r.off(k.a[0])), r.u16(r.off(k.a[0]) + 4), r.u16(r.off(k.a[0]) + 6)]
      if (size > 0 && size <= 0x8000 && tag < 0x20 && !sheets.has(tag)) sheets.set(tag, lzBytes(r, data).slice(0, size))
    }
  }
  return sheets.size >= 12 ? { palettes, palOrder, listAt, sheets } : null
}

interface Tpl {
  ptr: number
  tileTag: number
  palTag: number
  oam: number
  anims: number
}

// Gabarits : 24 octets {étiquette de tuiles, de palette, OAM, tables d'anims, images, anims affines, fonction} dans la zone
// de données qui suit la liste des palettes.
function scanTemplates(r: Reader, from: number, palTags: Set<number>, sheetTags: Set<number>): Tpl[] {
  const out: Tpl[] = []
  const end = Math.min(r.off(from) + 0xa00, r.rom.length - 24)
  for (let o = r.off(from); o < end; ) {
    const [tt, pt] = [r.u16(o), r.u16(o + 2)]
    const [oam, anims, images, aff, cb] = [4, 8, 12, 16, 20].map((d) => r.u32(o + d))
    const ok = sheetTags.has(tt) && palTags.has(pt) && isRom(r, oam) && isRom(r, anims) && isRom(r, aff) && (images === 0 || isRom(r, images)) && isRom(r, cb) && (cb & 1) === 1 && isRom(r, r.u32(r.off(anims)))
    if (ok && r.u16(r.off(oam)) >> 14 < 3) {
      out.push({ ptr: 0x08000000 + o, tileTag: tt, palTag: pt, oam, anims })
      o += 24
    } else o += 4
  }
  return out
}

function readAnim(r: Reader, ptr: number, maxImg: number): { frames: RouletteAnimFrame[]; end: { type: 'loop' | 'jump'; value: number } | null } {
  const frames: RouletteAnimFrame[] = []
  let end: { type: 'loop' | 'jump'; value: number } | null = null
  for (let o = r.off(ptr), n = 0; n < 40; o += 4, n++) {
    const t = (r.u16(o) << 16) >> 16
    if (t === -1) break
    if (t === -2 || t === -3) {
      end = { type: t === -3 ? 'loop' : 'jump', value: (r.u16(o + 2) << 16) >> 16 }
      break
    }
    if (t < 0 || t > maxImg) break // (la liste des chiffres du crédit n'a pas de fin dans le jeu : on s'arrête hors de la feuille)
    const b = r.u8(o + 2)
    frames.push({ img: t, dur: b & 63, hFlip: (b & 64) !== 0, vFlip: (b & 128) !== 0 })
  }
  return { frames, end }
}

export interface SpriteOut {
  templates: RouletteTemplate[]
  sprites: RouletteSprite[]
  atlas: { w: number; h: number; rgba: Buffer } | null
  ptrs: number[]
}

export function readSprites(r: Reader, run: RouletteRun, sh: SheetData): SpriteOut | null {
  const tpls = scanTemplates(r, sh.listAt, new Set(sh.palettes.keys()), new Set(sh.sheets.keys()))
  if (tpls.length !== ROULETTE_TEMPLATE_ROLES.length) return null
  // tables d'anims : chacune s'arrête au début de la suivante
  const tables = [...new Set(tpls.map((t) => t.anims))].sort((a, b) => a - b)
  const cells: { x: number; y: number; w: number; h: number; draw: (buf: Buffer, w: number, x: number, y: number) => void }[] = []
  const templates: RouletteTemplate[] = tpls.map((t, i) => {
    const o = r.off(t.oam)
    const shape = r.u16(o) >> 14
    const w = SIZES[shape][r.u16(o + 2) >> 14]
    const h = SIZES_H[shape][r.u16(o + 2) >> 14]
    const next = tables.find((a) => a > t.anims)
    const room = next === undefined ? 16 : (next - t.anims) >> 2
    const anims: RouletteAnimFrame[][] = []
    const loops: RouletteTemplate['loops'] = []
    for (let k = 0; k < Math.min(room, 16); k++) {
      const p = r.u32(r.off(t.anims) + k * 4)
      if (!isRom(r, p) || p >= t.anims) break // les listes de commandes précèdent leur table
      const sheetTiles = (sh.sheets.get(t.tileTag)?.length ?? 0) / 32
      const a = readAnim(r, p, sheetTiles - (w / 8) * (h / 8))
      anims.push(a.frames)
      loops.push(a.end)
    }
    const tpl: RouletteTemplate = {
      role: ROULETTE_TEMPLATE_ROLES[i], tileTag: t.tileTag, palTag: t.palTag, w, h,
      priority: (r.u16(o + 4) >> 10) & 3, affine: (r.u16(o) >> 8) & 3, anims, loops, cells: {}
    }
    const sheet = sh.sheets.get(t.tileTag)
    const pal = sh.palettes.get(t.palTag)
    const imgs = new Set(anims.flat().map((f) => f.img))
    if (!imgs.size) imgs.add(0) // table d anims vide : l image reste la 1re
    if (sheet && pal)
      for (const img of imgs)
        cells.push({ x: 0, y: 0, w, h, draw: (buf, bw, x, y) => (drawSprite(buf, bw, x, sheet, img, w, h, pal, y), void (tpl.cells[img] = { x, y })) })
    return tpl
  })
  // atlas : étagères de 512 px
  const W = 512
  let [x, y, rowH] = [0, 0, 0]
  const place = cells.map((c) => {
    if (x + c.w > W) ((x = 0), (y += rowH), (rowH = 0))
    const at = { x, y }
    x += c.w
    rowH = Math.max(rowH, c.h)
    return at
  })
  const H = y + rowH
  const rgba = Buffer.alloc(W * Math.max(H, 1) * 4)
  cells.forEach((c, i) => c.draw(rgba, W, place[i].x, place[i].y))
  // sprites créés à l'ouverture : appels dont r0 est un gabarit
  const idx = new Map(tpls.map((t, i) => [t.ptr, i]))
  const sprites: RouletteSprite[] = run.recs.filter((k) => idx.has(k.a[0])).map((k) => ({ tpl: idx.get(k.a[0])!, x: (k.a[1] << 16) >> 16, y: (k.a[2] << 16) >> 16, sub: k.a[3] & 0xff }))
  return { templates, sprites, atlas: { w: W, h: Math.max(H, 1), rgba }, ptrs: tpls.map((t) => t.ptr) }
}

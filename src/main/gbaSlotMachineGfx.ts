// Images de la machine à sous lues dans la ROM : PlaySlotMachine puis la fonction d'écran (12 étapes, une par appel)
// exécutées à l'émulateur Thumb. Le code de la machine tourne pour de vrai ; chaque appel hors de sa grappe est noté
// (cible, r0-r3) et remplacé : réserve de mémoire (r0 = taille) ou décompression LZ (r0 = données ROM, r1 = RAM).
// Dans les appels notés :
// - tuiles du meuble : (2, RAM, taille, 0) ; grilles : même cible que (2, ROM, 0x500, 0) — fond, et (3, RAM, 2, case)
//   cases du cache des rouleaux ; palettes : (ROM, couleur, octets) ;
// - feuilles de sprites : liste en RAM {données, taille, étiquette} (symboles 0..6, chiffres 7..16) ;
//   palettes de sprites : liste ROM {données, étiquette} ; CreateSprite(gabarit, x, y) : places des symboles et chiffres.
// - fiche d'aide : l'autre grille (2, ROM, 0x500, 0) citée par le code de la machine ;
// - meuble envoyé en tuiles + grille + palettes (redessiné en direct : lumières, boutons, compteur) ; effets : gbaSlotFx ;
// - écran numérique (scènes INSERT, STOP, WIN, LOSE, REEL TIME, BONUS) : gbaSlotDisplay.
import { Cpu, Memory, lz77 } from '@shared/thumb'
import { inCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls } from '@shared/romScan'
import type { SlotGfxMeta, SlotMachineMeta } from '@shared/slotMachine'
import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { SCREEN_H, SCREEN_W, drawBg, drawSprite, isData, isRom, isThumb, readTemplate } from './gbaSpriteKit'
import { readMachineLuck, readSlotCode, type SlotCode } from './gbaSlotMachine'
import { readSlotFx } from './gbaSlotFx'
import { readReelTime } from './gbaSlotReelTime'
import { readSlotDisplay, subspriteParts } from './gbaSlotDisplay'

export interface Rec {
  target: number
  a: number[]
  v: number // 1er mot de 16 bits pointé par r1 au moment de l appel (case de grille posée)
}

const isRam = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3

export interface SetupRun {
  mem: Memory
  cpu: Cpu
  recs: Rec[] // appels hors grappe notés (les exécutions suivantes continuent d'y ajouter)
}

function runSetup(r: Reader, code: SlotCode): SetupRun | null {
  const task = romLiterals(r.rom, code.entry, 60).find((v) => isThumb(r, v) && inCluster(code.cluster, v))
  const cb2 = task === undefined ? null : thumbCalls(r.rom, task & ~1, 120).calls.find((k) => isThumb(r, k.args[0]) && inCluster(code.cluster, k.args[0]!))
  if (!cb2) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const cpu = new Cpu(mem)
  const recs: Rec[] = []
  let heap = 0x02000000 // comme le tas du jeu : début de l EWRAM, sous les variables du code
  cpu.hook = (addr, c) => {
    if (inCluster(code.cluster, addr)) return false
    const a = [c.r[0], c.r[1], c.r[2], c.r[3]]
    recs.push({ target: addr, a, v: isRam(a[1]) ? mem.r16(a[1]) : 0 })
    if (isRom(r, a[0]) && r.u8(r.off(a[0])) === 0x10 && isRam(a[1])) lz77(mem, a[0], a[1])
    if (a[0] > 0 && a[0] <= 0x8000) {
      c.r[0] = heap
      for (let i = 0; i < a[0]; i++) mem.w8(heap + i, 0)
      heap += (a[0] + 7) & ~7
    } else c.r[0] = 0
    return true
  }
  cpu.call(code.entry | 1, [0, 0], 200000)
  for (let i = 0; i < 12; i++) cpu.call(cb2.args[0]!, [], 400000)
  return { mem, cpu, recs }
}

const pal16 = (mem: Memory, src: number): number[] => Array.from({ length: 16 }, (_, i) => mem.r16(src + i * 2) & 0x7fff)

export function readSlotGfx(r: Reader, code: SlotCode): { meta: SlotGfxMeta; files: { name: string; data: Buffer }[] } | null {
  const run = runSetup(r, code)
  if (!run) return null
  const { mem, recs } = run
  const mapCall = recs.find((k) => k.a[0] === 2 && k.a[2] === 0x500 && isData(r, k.a[1]))
  const tileCall = recs.find((k) => k.a[0] === 2 && isRam(k.a[1]) && k.a[2] >= 0x1000 && k.a[3] === 0)
  if (!mapCall || !tileCall) return null
  const tiles = Uint8Array.from({ length: tileCall.a[2] }, (_, i) => mem.r8(tileCall.a[1] + i))
  // palettes du fond : LoadPalette(source, 1re couleur, octets)
  const bgPal: number[] = Array(256).fill(0)
  const palTarget = recs.find((k) => isData(r, k.a[0]) && k.a[1] === 0 && k.a[2] >= 0x20 && k.a[2] <= 0x200 && k.a[2] % 0x20 === 0)?.target
  for (const k of recs.filter((x) => x.target === palTarget && x.a[1] < 0x100 && x.a[2] <= 0x200))
    for (let i = 0; i < k.a[2] / 2; i++) bgPal[k.a[1] + i] = mem.r16(k.a[0] + i * 2) & 0x7fff
  const romMap = (p: number): Uint8Array => Uint8Array.from(r.rom.subarray(r.off(p), r.off(p) + 0x800))
  const overlay = new Uint8Array(0x800)
  for (const k of recs.filter((x) => x.target === mapCall.target && x.a[0] === 3 && x.a[2] === 2 && isRam(x.a[1]) && x.a[3] < 0x400)) {
    const v = mem.r16(k.a[1])
    overlay[k.a[3] * 2] = v & 255
    overlay[k.a[3] * 2 + 1] = v >> 8
  }
  // fiche d'aide : autre grille 0x500 chargée sur le fond 2 par le code de la machine
  let info: number | null = null
  for (const f of code.cluster.funcs)
    for (const k of thumbCalls(r.rom, f, 200).calls)
      if (k.target === mapCall.target && k.args[0] === 2 && k.args[2] === 0x500 && isData(r, k.args[1]) && k.args[1] !== mapCall.a[1]) info ??= k.args[1]
  // feuilles de sprites (liste en RAM) et palettes (liste ROM)
  const sheets = new Map<number, { data: number; size: number }>()
  for (const k of recs.filter((x) => isRam(x.a[0]))) {
    const list: { data: number; size: number; tag: number }[] = []
    for (let o = k.a[0]; mem.r32(o) !== 0 && list.length < 40; o += 8) list.push({ data: mem.r32(o), size: mem.r16(o + 4), tag: mem.r16(o + 6) })
    if ([0, 1, 2, 3, 4, 5, 6, 7].every((t) => list.some((e) => e.tag === t && isRom(r, e.data))))
      for (const e of list) sheets.set(e.tag, e)
  }
  const sprPals = new Map<number, number>()
  for (const k of recs.filter((x) => isData(r, x.a[0]) && isRom(r, r.u32(r.off(x.a[0]))))) {
    const list: { data: number; tag: number }[] = []
    for (let o = r.off(k.a[0]); r.u32(o) !== 0 && list.length < 16; o += 8) list.push({ data: r.u32(o), tag: r.u16(o + 4) })
    if (list.length >= 4 && list.every((e) => isRom(r, e.data)) && new Set(list.map((e) => e.tag)).size === list.length) for (const e of list) sprPals.set(e.tag, e.data)
  }
  // CreateSprite(gabarit, x, y) : symboles (feuille 0) et chiffres (feuille 7)
  const sprites = recs.flatMap((k) => {
    const t = isData(r, k.a[0]) ? readTemplate(r, k.a[0]) : null
    return t ? [{ t, x: (k.a[1] << 16) >> 16, y: (k.a[2] << 16) >> 16 }] : []
  })
  const sym = sprites.filter((s) => s.t.tileTag === 0)
  const dig = sprites.filter((s) => s.t.tileTag === 7)
  if (sym.length < 3 || dig.length < 8 || sheets.size < 17) return null
  const symPal = sprPals.get(sym[0].t.palTag)
  const digPal = sprPals.get(dig[0].t.palTag)
  if (symPal === undefined || digPal === undefined) return null

  const files: { name: string; data: Buffer }[] = []
  const png = (name: string, w: number, h: number, px: Buffer): void => void files.push({ name, data: encodePngRgba(w, h, px) })
  png('slot-menu.png', SCREEN_W, SCREEN_H, drawBg(tiles, romMap(mapCall.a[1]), bgPal, true))
  png('slot-overlay.png', SCREEN_W, SCREEN_H, drawBg(tiles, overlay, bgPal, true))
  if (info !== null) png('slot-info.png', SCREEN_W, SCREEN_H, drawBg(tiles, romMap(info), bgPal, true))
  const sheetBytes = (tag: number): Uint8Array => {
    const s = sheets.get(tag)!
    return Uint8Array.from({ length: s.size }, (_, i) => mem.r8(s.data + i))
  }
  const sp = pal16(mem, symPal)
  const symStrip = Buffer.alloc(7 * 32 * 32 * 4)
  for (let i = 0; i < 7; i++) drawSprite(symStrip, 7 * 32, i * 32, sheetBytes(i), 0, 32, 32, sp)
  png('slot-symbols.png', 7 * 32, 32, symStrip)
  const dp = pal16(mem, digPal)
  const digStrip = Buffer.alloc(10 * 8 * 16 * 4)
  for (let i = 0; i < 10; i++) drawSprite(digStrip, 10 * 8, i * 8, sheetBytes(7 + i), 0, 8, 16, dp)
  png('slot-digits.png', 10 * 8, 16, digStrip)
  // éclair du compteur Pikachu : gabarit sans étiquette (0xFFFF) 8x8 dont l'image ROM fait 0x20 octets
  let bolt = false
  for (const p of [...code.cluster.data].sort((a, b) => a - b)) {
    const t = readTemplate(r, p)
    const o = r.off(p)
    const imgs = t && t.tileTag === 0xffff && t.w === 8 && t.h === 8 ? r.u32(o + 12) : 0
    if (!isRom(r, imgs) || r.u16(r.off(imgs) + 4) !== 0x20 || !isRom(r, r.u32(r.off(imgs)))) continue
    const pal = sprPals.get(t!.palTag)
    if (pal === undefined) continue
    const px = Buffer.alloc(8 * 8 * 4)
    drawSprite(px, 8, 0, Uint8Array.from(r.rom.subarray(r.off(r.u32(r.off(imgs))), r.off(r.u32(r.off(imgs))) + 0x20)), 0, 8, 8, pal16(mem, pal))
    png('slot-bolt.png', 8, 8, px)
    bolt = true
    break
  }
  const menuPal = recs.find((k) => k.target === palTarget && k.a[1] === 0)?.a[0] ?? 0
  const fx = readSlotFx(r, code.cluster, code.states, run, mapCall.target, menuPal)
  if (!fx) return null
  const display = readSlotDisplay(r, code.cluster, run, sheets, sprPals)
  const rt = readReelTime(r, code.cluster, run, mapCall.target, tiles, bgPal, sprPals)
  if (rt) files.push(...rt.files)
  const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64')
  const xs = (list: { x: number }[]): number[] => [...new Set(list.map((s) => s.x))]
  // fond des rouleaux : feuille seule {RAM, 0x800, étiquette} faite d'une même tuile ; couleur de son 1er pixel
  const bgSheet = recs.find((k) => isRam(k.a[0]) && isRam(mem.r32(k.a[0])) && mem.r16(k.a[0] + 4) === 0x800)
  const backdrop = bgSheet ? sp[mem.r8(mem.r32(bgSheet.a[0])) & 15] : sp[0]
  // sprite de ce fond (CreateSprite avec son étiquette) et ses sous-sprites (appel suivant, table ROM) : cases des rouleaux,
  // devant l'écran numérique (même priorité, placé avant lui par la console)
  const bgTag = bgSheet ? mem.r16(bgSheet.a[0] + 6) : -1
  const bgAt = recs.findIndex((k) => isData(r, k.a[0]) && readTemplate(r, k.a[0])?.tileTag === bgTag)
  let reelBg: { x: number; y: number; w: number; h: number }[] = []
  if (bgAt >= 0) {
    const [bx, by] = [(recs[bgAt].a[1] << 16) >> 16, (recs[bgAt].a[2] << 16) >> 16]
    for (const k of recs.slice(bgAt + 1, bgAt + 6)) {
      const parts = isData(r, k.a[1]) ? subspriteParts(r, k.a[1], 0) : null
      if (!parts || reelBg.length) continue
      reelBg = parts.map((p) => ({ x: bx + p.x, y: by + p.y, w: p.w, h: p.h }))
    }
  }
  const meta: SlotGfxMeta = {
    reelX: xs(sym),
    digits: { y: dig[0].y, credit: xs(dig.slice(0, dig.length / 2)), payout: xs(dig.slice(dig.length / 2)) },
    backdrop,
    reelBg,
    screen: bgPal[0],
    info: info !== null,
    bg: { tiles: b64(tiles), menu: b64(romMap(mapCall.a[1]).subarray(0, 0x500)), pal: bgPal },
    fx,
    bolt,
    display,
    reelTime: rt?.meta ?? null
  }
  return { meta, files }
}

// Tout ce qu'il faut à l'écran : slot-machine.json + images.
export function extractSlotMachine(r: Reader): { meta: SlotMachineMeta; files: { name: string; data: Buffer }[] } | null {
  const code = readSlotCode(r)
  const luck = code ? readMachineLuck(r) : null
  const gfx = code && luck ? readSlotGfx(r, code) : null
  if (!code || !luck || !gfx) return null
  return { meta: { luck, rules: code.rules, se: code.se, texts: code.texts, gfx: gfx.meta }, files: gfx.files }
}

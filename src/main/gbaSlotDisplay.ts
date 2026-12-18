// Écran numérique de la machine à sous lu dans la ROM, après l'écran exécuté à l'émulateur (gbaSlotMachineGfx) :
// - scènes : table de 7 pointeurs vers des listes {sprite, rôle, n° interne} (4 octets) finies par 0xFF ;
// - la fonction qui cite cette table appelle celle qui crée un sprite de scène : ses littéraux = table des fonctions de
//   mouvement par rôle (35, dans la grappe) et places de départ (s16 x, y par rôle, collées juste avant cette table) ;
// - celle-ci appelle la création elle-même : gabarits (un par sprite), tables d'images en RAM (remplies par l'écran),
//   tables de sous-sprites (collées après les gabarits) ;
// - rôles reconnus à la forme de la table des fonctions (rôles qui partagent une fonction) ; Poké Ball qui brille :
//   table de 4 palettes ROM citée par sa fonction.
// Images : sprite sans étiquette = image n de sa table RAM ; avec étiquette = tuile n de sa feuille (liste en RAM).
import type { DispAnimCmd, DispImage, DispSprite, SlotDisplayMeta } from '@shared/slotDisplayTypes'
import type { CodeCluster } from '@shared/romCluster'
import { inCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls } from '@shared/romScan'
import type { Reader } from './gbaMaps'
import { SIZES, SIZES_H, isData, isRom, readTemplate } from './gbaSpriteKit'
import type { SetupRun } from './gbaSlotMachineGfx'

const SCENES = 7
const ROLES = 35
// rôles qui partagent une fonction de mouvement (lettre = 1re apparition), dans l'ordre de la console
const ROLE_SHAPE = 'ABBBBCDAAEFGHIJKALMMMMMMMMNNNNNNNNO'
const isRam = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3

function listLen(r: Reader, p: number): number {
  if (!isData(r, p)) return -1
  for (let n = 0, o = r.off(p); n < 16; n++, o += 4) if (r.u8(o) === 0xff) return n
  return -1
}

function shapeOf(ptrs: number[]): string {
  const seen = new Map<number, string>()
  return ptrs.map((p) => seen.get(p) ?? (seen.set(p, String.fromCharCode(65 + seen.size)), seen.get(p)!)).join('')
}

// table d'animations (commandes rangées juste avant elle) : finie à la 1re valeur qui n'est pas un pointeur vers
// l'arrière, ou au début d'une autre table (`others`)
export function readAnims(r: Reader, table: number, others: Set<number>): DispAnimCmd[][] {
  const out: DispAnimCmd[][] = []
  for (let a = 0; a < 8; a++) {
    const p = r.u32(r.off(table) + a * 4)
    if (!isData(r, p) || p >= table || (a > 0 && others.has(table + a * 4))) break
    const cmds: DispAnimCmd[] = []
    for (let o = r.off(p); cmds.length < 32; o += 4) {
      const v = r.u16(o)
      if (v === 0xfffe) cmds.push({ jump: r.u16(o + 2) & 0x3f }) // ANIMCMD_JUMP (-2)
      if (v >= 0xfffc) break
      const f = r.u16(o + 2)
      cmds.push({ img: v, dur: f & 0x3f, h: (f & 0x40) !== 0, v: (f & 0x80) !== 0 })
    }
    if (!cmds.length) break
    out.push(cmds)
  }
  return out
}

export interface Part {
  x: number
  y: number
  w: number
  h: number
  tile: number
}

// Table n° k d'une liste de tables de sous-sprites {nombre, pointeur} ; chaque sous-sprite : x, y (s8), forme, taille, tuile.
export function subspriteParts(r: Reader, st: number, k: number): Part[] | null {
  const cnt = r.u8(r.off(st) + k * 8)
  const sp = r.u32(r.off(st) + k * 8 + 4)
  if (cnt < 1 || cnt > 32 || !isData(r, sp)) return null
  const parts: Part[] = []
  for (let j = 0; j < cnt; j++) {
    const o = r.off(sp) + j * 4
    const bits = r.u16(o + 2)
    const sh = bits & 3
    const sz = (bits >> 2) & 3
    if (sh > 2) return null
    parts.push({ x: (r.u8(o) << 24) >> 24, y: (r.u8(o + 1) << 24) >> 24, w: SIZES[sh][sz], h: SIZES_H[sh][sz], tile: (bits >> 4) & 0x3ff })
  }
  return parts
}

function compose(parts: Part[], tiles: (t: number) => Uint8Array | null): DispImage | null {
  const x0 = Math.min(...parts.map((p) => p.x))
  const y0 = Math.min(...parts.map((p) => p.y))
  const w = Math.max(...parts.map((p) => p.x + p.w)) - x0
  const h = Math.max(...parts.map((p) => p.y + p.h)) - y0
  const px = new Uint8Array(w * h)
  for (const p of parts) {
    const tw = p.w / 8
    for (let ty = 0; ty < p.h / 8; ty++)
      for (let tx = 0; tx < tw; tx++) {
        const t = tiles(p.tile + ty * tw + tx)
        if (!t) return null
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const b = t[y * 4 + (x >> 1)]
            const ci = x & 1 ? b >> 4 : b & 15
            if (ci) px[(p.y - y0 + ty * 8 + y) * w + p.x - x0 + tx * 8 + x] = ci
          }
      }
  }
  return { w, h, ox: x0, oy: y0, px: Buffer.from(px).toString('base64') }
}

export function readSlotDisplay(
  r: Reader,
  cl: CodeCluster,
  run: SetupRun,
  sheets: Map<number, { data: number; size: number }>,
  sprPals: Map<number, number>
): SlotDisplayMeta | null {
  const { mem } = run
  const sorted = [...cl.data].sort((a, b) => a - b)
  const sceneTable = sorted.find((p) => Array.from({ length: SCENES }, (_, i) => listLen(r, r.u32(r.off(p) + i * 4))).every((n) => n > 0))
  if (sceneTable === undefined) return null
  // création d'un sprite de scène : appelée par la fonction qui cite la table des scènes
  let roleFns: number[] | null = null
  let coordsAt = 0
  let create = 0
  for (const f of cl.funcs) {
    if (roleFns || !romLiterals(r.rom, f, 60).includes(sceneTable)) continue
    for (const c of thumbCalls(r.rom, f, 120).calls) {
      if (!inCluster(cl, c.target)) continue
      const lits = romLiterals(r.rom, c.target, 30)
      const fns = lits.map((v) => cl.tables.get(v)).find((t) => t?.length === ROLES)
      const inner = thumbCalls(r.rom, c.target, 60).calls.find((k) => inCluster(cl, k.target))
      if (!fns || !inner) continue
      const tableAt = lits.find((v) => cl.tables.get(v) === fns)!
      // places : collées juste avant la table des fonctions (2 octets de bourrage au plus)
      const base = lits.find((v) => isData(r, v) && v <= tableAt - ROLES * 4 && v >= tableAt - ROLES * 4 - 4)
      if (base === undefined) continue
      roleFns = fns
      coordsAt = base
      create = inner.target
      break
    }
  }
  if (!roleFns || shapeOf(roleFns) !== ROLE_SHAPE) return null
  // gabarits, images (RAM), sous-sprites
  const lits = romLiterals(r.rom, create, 80)
  const roms = lits.filter((v) => isData(r, v)).sort((a, b) => a - b)
  const tmplAt = roms.find((v) => isData(r, r.u32(r.off(v))))
  const subAt = tmplAt === undefined ? undefined : roms.find((v) => v > tmplAt)
  if (tmplAt === undefined || subAt === undefined) return null
  const n = (subAt - tmplAt) / 4
  const imgTabs = lits.find((v) => {
    if (!isRam(v)) return false
    const e = Array.from({ length: n }, (_, i) => mem.r32(v + i * 4))
    return e.every((x) => x === 0 || isRam(x)) && e.filter((x) => x !== 0).length >= 10
  })
  if (imgTabs === undefined || n < 10 || n > 40) return null
  let pal: number | null = null
  // débuts des tables d'animations : celles des gabarits de l'écran et de tous les gabarits cités par la grappe
  const animTables = new Set(Array.from({ length: n }, (_, i) => r.u32(r.off(r.u32(r.off(tmplAt) + i * 4)) + 8)))
  for (const p of sorted) if (readTemplate(r, p)) animTables.add(r.u32(r.off(p) + 8))
  const sprites: (DispSprite | null)[] = []
  for (let i = 0; i < n; i++) {
    const t = r.off(r.u32(r.off(tmplAt) + i * 4))
    const tileTag = r.u16(t)
    const oam = r.u32(t + 4)
    const animsAt = r.u32(t + 8)
    const imgTab = mem.r32(imgTabs + i * 4)
    const sheet = sheets.get(tileTag)
    if (imgTab === 0) {
      sprites.push(null) // sprite vide (la console n'a pas d'image pour lui)
      continue
    }
    if (!isData(r, oam) || !isData(r, animsAt) || (tileTag !== 0xffff && !sheet)) return null
    pal ??= sprPals.get(r.u16(t + 2)) ?? null
    const shape = r.u16(r.off(oam)) >> 14
    const size = r.u16(r.off(oam) + 2) >> 14
    const anims = readAnims(r, animsAt, animTables)
    // tables de sous-sprites {nombre, pointeur}
    const subs: Part[][] = []
    const st = r.u32(r.off(subAt) + i * 4)
    if (isData(r, st))
      for (let k = 0; k < 2; k++) {
        const parts = subspriteParts(r, st, k)
        if (!parts) break
        subs.push(parts)
      }
    if (shape > 2 || (isData(r, st) && !subs.length)) return null
    const w = SIZES[shape][size]
    const h = SIZES_H[shape][size]
    const imgs = new Set(anims.flatMap((a) => a.flatMap((c) => ('img' in c ? [c.img] : []))))
    const images: Record<string, DispImage> = {}
    for (const img of imgs) {
      // source des tuiles de cette image
      let src: number
      let len: number
      let first = 0
      if (tileTag === 0xffff) {
        // images de même taille à la suite dans la table RAM
        src = mem.r32(imgTab + img * 8)
        len = mem.r16(imgTab + img * 8 + 4)
        if (len !== mem.r16(imgTab + 4)) continue
      } else {
        src = sheet!.data
        len = sheet!.size
        first = img
      }
      if (!isRam(src) && !isRom(r, src)) continue
      const tiles = (k: number): Uint8Array | null =>
        (first + k) * 32 + 32 > len && tileTag === 0xffff ? null : Uint8Array.from({ length: 32 }, (_, b) => mem.r8(src + (first + k) * 32 + b))
      const tables = subs.length ? subs.map((p, k) => [k, p] as const) : [[-1, [{ x: -w / 2, y: -h / 2, w, h, tile: 0 }]] as const]
      for (const [k, parts] of tables) {
        const im = compose([...parts], tiles)
        if (im) images[`${k}:${img}`] = im
      }
    }
    sprites.push({ anims, images, tables: subs.length })
  }
  // palettes : celle de l'écran, et les 4 de la Poké Ball qui brille (citées par une fonction de rôle)
  const colors = (p: number): number[] => Array.from({ length: 16 }, (_, i) => r.u16(r.off(p) + i * 2) & 0x7fff)
  let shine: number[][] | null = null
  for (const f of new Set(roleFns))
    for (const v of romLiterals(r.rom, f & ~1, 30)) {
      if (shine || !isData(r, v)) continue
      const ps = [0, 1, 2, 3].map((i) => r.u32(r.off(v) + i * 4))
      // 3 reflets puis la palette normale de l'écran
      if (ps[3] === pal && ps.every((p) => isData(r, p))) shine = ps.map(colors)
    }
  if (pal === null || !shine) return null
  const scenes = Array.from({ length: SCENES }, (_, s) => {
    const p = r.off(r.u32(r.off(sceneTable) + s * 4))
    return Array.from({ length: listLen(r, r.u32(r.off(sceneTable) + s * 4)) }, (_, k): [number, number, number] => [
      r.u8(p + k * 4),
      r.u8(p + k * 4 + 1),
      (r.u16(p + k * 4 + 2) << 16) >> 16
    ])
  })
  if (scenes.flat().some(([sp, role]) => sp >= n || role >= ROLES)) return null
  const coords = Array.from({ length: ROLES }, (_, k): [number, number] => [(r.u16(r.off(coordsAt) + k * 4) << 16) >> 16, (r.u16(r.off(coordsAt) + k * 4 + 2) << 16) >> 16])
  return { scenes, coords, sprites, pal: colors(pal), shine }
}

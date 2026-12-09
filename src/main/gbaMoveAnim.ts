import { decompressLz77 } from '@shared/lz77'
import type { MoveAnimData, AnimCmd, SpriteTemplate, AnimFrame, AffineFrame } from '@shared/moveAnimTypes'
import { findRuns, lzSize } from './gbaBattle'
import { findAnimBgSetup } from './gbaAnimBg'
import type { Reader } from './gbaMaps'
import { fingerprintRom } from '@shared/fingerprint'
import { readTemplateRom } from '@shared/templateRead'
import { romLiterals } from '@shared/romScan'
import { findShinyAnim } from './gbaShiny'

// Tailles fixes des commandes d'un script d'animation (hors createsprite/createvisualtask/createsoundtask).
const FIXED: Record<number, number> = {
  0x00: 3, 0x01: 3, 0x04: 2, 0x05: 1, 0x06: 1, 0x07: 1, 0x08: 1, 0x09: 3, 0x0a: 2, 0x0b: 2,
  0x0c: 3, 0x0d: 1, 0x0e: 5, 0x0f: 1, 0x10: 4, 0x11: 9, 0x12: 6, 0x13: 5, 0x14: 2, 0x15: 1,
  0x16: 1, 0x17: 1, 0x18: 2, 0x19: 4, 0x1a: 2, 0x1b: 7, 0x1c: 6, 0x1d: 5, 0x1e: 3, 0x20: 1,
  0x21: 8, 0x22: 2, 0x23: 2, 0x24: 5, 0x25: 4, 0x26: 7, 0x27: 7, 0x28: 2, 0x29: 1, 0x2a: 2,
  0x2b: 2, 0x2c: 2, 0x2d: 2, 0x2e: 2, 0x2f: 1
}
const MAX_MOVES = 400
function cmdLen(r: Reader, o: number): number {
  const op = r.u8(o)
  if (op === 0x02 || op === 0x03) return 7 + 2 * r.u8(o + 6)
  if (op === 0x1f) return 6 + 2 * r.u8(o + 5)
  return FIXED[op] ?? -1
}

interface Walk {
  ok: boolean
  cmds: { o: number; op: number; len: number }[]
}

function walk(r: Reader, start: number, cache: Map<number, Walk>): Walk {
  const hit = cache.get(start)
  if (hit) return hit
  const cmds: Walk['cmds'] = []
  let ok = false
  let o = start
  for (let n = 0; n < 2000; n++) {
    if (o < 0 || o >= r.rom.length) break
    const len = cmdLen(r, o)
    if (len < 0) break
    const op = r.u8(o)
    cmds.push({ o, op, len })
    if (op === 0x08 || op === 0x0f || op === 0x13) {
      ok = true
      break
    }
    o += len
  }
  const w = { ok, cmds }
  cache.set(start, w)
  return w
}

// Empreinte d'une fonction du jeu (Thumb) : octets de son début, appels (BL) masqués.
// Elle sert à reconnaître la même fonction dans une autre ROM (adresses différentes, code identique).
export function fingerprint(r: Reader, addr: number): string {
  return fingerprintRom(r.rom, addr)
}

export interface MoveAnimFiles {
  data: MoveAnimData
  gfx: { pics: Record<string, string>; pals: Record<string, number[]> }
}

// Retrouve la table des animations d'attaques (suite de pointeurs vers des scripts valides) puis
// décode tous les scripts, les modèles de sprites et les images d'effets. Aucune adresse codée en dur.
export function extractMoveAnims(r: Reader): MoveAnimFiles | null {
  const cache = new Map<number, Walk>()
  const runs = findRuns(r, 4, (p) => {
    const v = r.u32(p)
    return r.isPtr(v) && walk(r, r.off(v), cache).ok
  }, 300).sort((a, b) => b.len - a.len)
  const table = runs[0]
  if (!table) return null
  const count = Math.min(table.len, MAX_MOVES)

  const scripts: Record<string, AnimCmd[]> = {}
  const templates: Record<string, SpriteTemplate> = {}
  const tags = new Set<number>()
  const taskAddrs: Record<string, string> = {}
  const key = (o: number): string => o.toString(16)
  const stack: number[] = []
  for (let i = 0; i < count; i++) stack.push(r.off(r.u32(table.start + i * 4)))

  while (stack.length > 0) {
    const s = stack.pop() as number
    if (scripts[key(s)]) continue
    const w = walk(r, s, cache)
    const cmds: AnimCmd[] = []
    scripts[key(s)] = cmds
    for (const c of w.cmds) {
      const o = c.o
      const bytes: number[] = []
      for (let i = 1; i < c.len; i++) bytes.push(r.u8(o + i))
      if (c.op === 0x00 || c.op === 0x01) {
        const tag = r.u16(o + 1)
        if (c.op === 0) tags.add(tag)
        cmds.push([c.op, tag])
      } else if (c.op === 0x02) {
        const tp = r.u32(o + 1)
        const args: number[] = []
        for (let i = 0; i < r.u8(o + 6); i++) args.push(r.u16(o + 7 + i * 2))
        const k = key(r.off(tp))
        if (!templates[k] && r.isPtr(tp)) {
          const t = readTemplateRom(r.rom, r.off(tp))
          if (t) templates[k] = t
        }
        cmds.push([2, k, r.u8(o + 5), ...args])
      } else if (c.op === 0x03 || c.op === 0x1f) {
        const base = c.op === 0x03 ? 1 : 1
        const fn = r.u32(o + base)
        const n = c.op === 0x03 ? r.u8(o + 6) : r.u8(o + 5)
        const argAt = c.op === 0x03 ? o + 7 : o + 6
        const args: number[] = []
        for (let i = 0; i < n; i++) args.push(r.u16(argAt + i * 2))
        const id = r.isPtr(fn & ~1) ? fingerprint(r, fn | 1) : '0'
        taskAddrs[id] = (fn & ~1).toString(16)
        cmds.push([c.op, id, c.op === 0x03 ? r.u8(o + 5) : 0, ...args])
      } else if (c.op === 0x0e || c.op === 0x13 || c.op === 0x24) {
        const target = r.off(r.u32(o + 1))
        stack.push(target)
        cmds.push([c.op, key(target)])
      } else if (c.op === 0x11) {
        const a = r.off(r.u32(o + 1))
        const b = r.off(r.u32(o + 5))
        stack.push(a, b)
        cmds.push([c.op, key(a), key(b)])
      } else if (c.op === 0x12) {
        const target = r.off(r.u32(o + 2))
        stack.push(target)
        cmds.push([c.op, r.u8(o + 1), key(target)])
      } else if (c.op === 0x21) {
        const target = r.off(r.u32(o + 4))
        stack.push(target)
        cmds.push([c.op, r.u8(o + 1), r.u16(o + 2), key(target)])
      } else {
        cmds.push([c.op, ...bytes])
      }
    }
  }

  // Tables des images (pointeur LZ77, taille, étiquette) et des palettes (pointeur LZ77, étiquette).
  const isPic = (p: number): boolean => lzSize(r, r.u32(p)) > 0 && r.u16(p + 4) > 0 && r.u16(p + 6) >= 10000 && r.u16(p + 6) < 12000
  const isPal = (p: number): boolean => {
    const size = lzSize(r, r.u32(p))
    const tag = r.u16(p + 4)
    // jusqu'à 16 palettes (l'étiquette 10206 en a 5 : avant, la table s'arrêtait là)
    return size >= 0x20 && size <= 0x200 && size % 0x20 === 0 && tag >= 10000 && tag < 12000 && r.u16(p + 6) === 0
  }
  const best = (runs: { start: number; len: number }[]): { start: number; len: number } | null =>
    runs.sort((a, b) => b.len - a.len)[0] ?? null
  const picRun = best(findRuns(r, 8, isPic, 80))
  const palRun = best(findRuns(r, 8, isPal, 80))
  if (!picRun || !palRun) return null
  const pics: Record<string, string> = {}
  const pals: Record<string, number[]> = {}
  const picAt = new Map<number, number>()
  const palAt = new Map<number, number>()
  for (let i = 0; i < picRun.len; i++) picAt.set(r.u16(picRun.start + i * 8 + 6), r.u32(picRun.start + i * 8))
  for (let i = 0; i < palRun.len; i++) palAt.set(r.u16(palRun.start + i * 8 + 4), r.u32(palRun.start + i * 8))
  const shiny = findShinyAnim(r) ?? undefined
  for (const t of [...Object.values(templates), ...(shiny ? [shiny.big] : [])]) {
    tags.add(t.tile)
    tags.add(t.pal)
  }
  for (const tag of tags) {
    const pic = picAt.get(tag)
    const pal = palAt.get(tag)
    try {
      if (pic !== undefined) pics[tag] = Buffer.from(decompressLz77(r.rom, r.off(pic))).toString('base64')
      if (pal !== undefined) {
        const bytes = decompressLz77(r.rom, r.off(pal))
        const colors: number[] = []
        for (let c = 0; c + 1 < bytes.length; c += 2) colors.push(bytes[c] | (bytes[c + 1] << 8))
        pals[tag] = colors
      }
    } catch {
      // image illisible : l'effet sera ignoré
    }
  }
  const moves: string[] = []
  for (let i = 0; i < count; i++) moves.push(key(r.off(r.u32(table.start + i * 4))))
  const bg = findAnimBgSetup(r) ?? undefined
  const cmds = findCmdTable(r, (picRun.start + 0x08000000) >>> 0)
  return { data: { moves, scripts, templates, taskAddrs, bg, cmds, shiny }, gfx: { pics, pals } }
}

// Table des 48 commandes des scripts d'animations : 48 fonctions Thumb à la suite, dont la 2e
// (unloadspritegfx) charge l'adresse de la table des images d'effets.
const NUM_CMDS = 0x30
function findCmdTable(r: Reader, picTable: number): string[] | undefined {
  const isFn = (v: number): boolean => (v & 1) === 1 && r.isPtr(v & ~1)
  for (let p = 0; p + NUM_CMDS * 4 <= r.rom.length; p += 4) {
    let ok = true
    for (let i = 0; i < NUM_CMDS && ok; i++) ok = isFn(r.u32(p + i * 4))
    if (ok && romLiterals(r.rom, r.u32(p + 4), 40).includes(picTable)) return Array.from({ length: NUM_CMDS }, (_, i) => (r.u32(p + i * 4) & ~1).toString(16))
  }
  return undefined
}

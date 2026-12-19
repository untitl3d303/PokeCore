// Décors de combat « spéciaux » d'Émeraude (arène, Conseil des 4, Maître, Groudon / Kyogre / Rayquaza, Repaires), lus dans le code.
// La fonction qui dessine le décor principal est la seule du jeu qui cite la table des 10 décors ; on l'émule (Thumb) avec
// des drapeaux de combat différents et on note les 3 paquets compressés (tuiles, carte, palette) qu'elle charge.
// - drapeaux : on cherche dans les mots EWRAM de son pool celui qui, mis à « Groudon », donne les tuiles de la grotte.
// - scène de la carte : l'appel qui rend un octet lu en RAM (GetCurrentMapBattleScene), remplacé par la scène 0..8.
// - dresseurs : pour chaque fiche, les paquets obtenus ; ceux qui changent selon la classe = arène / Maître.
import { Cpu, Memory } from '@shared/thumb'
import { functionStart, romLiterals } from '@shared/romScan'
import { BG_VARIANT_SCENES, type BgVariant } from '@shared/battleBg'
import { lzSize } from './gbaBattle'
import type { Reader } from './gbaMaps'
import { ENTRY_SIZE_BG, renderBattleBgParts, findBattleBgTable, type BattleBgFile } from './gbaBattleBg'
import { encodePng } from './png'
import { findTrainerTable, TRAINER_SIZE, type TrainerData } from './gbaTrainers'

const BASE = 0x08000000
const FLAG_TRAINER = 1 << 3
const FLAG_LINK = 1 << 1
const FLAG_GROUDON = 1 << 28
const FLAG_KYOGRE = 1 << 29
const FLAG_RAYQUAZA = 1 << 30
const STEPS = 4000
const TABLE_CAVE = 7 // numéros de la table (voir shared/battleBg TERRAIN)
const TABLE_WATER = 4

export interface BgParts {
  tiles: number
  map: number
  pal: number
}
const same = (a: BgParts | null, b: BgParts | null): boolean => !!a && !!b && a.tiles === b.tiles && a.map === b.map && a.pal === b.pal

export interface BgVariants {
  files: BattleBgFile[]
  variants: BgVariant[]
  trainerBg: Record<number, BgVariant> // numéro de dresseur -> décor (arène, Maître)
}

// Exécute la fonction ; rend les 3 premiers paquets compressés chargés (tuiles, carte, palette).
function trace(rom: Uint8Array, r: Reader, fn: number, flagsVar: number, flags: number, setup: (m: Memory) => void, sceneFn: number | null, scene: number): BgParts | null {
  const mem = new Memory(rom)
  mem.w32(flagsVar, flags)
  setup(mem)
  const cpu = new Cpu(mem)
  const got: number[] = []
  cpu.hook = (addr, c) => {
    if (addr === fn) return false
    if (sceneFn !== null && addr === sceneFn) {
      c.r[0] = scene
      return true
    }
    if (c.r[0] >>> 24 === 8 && lzSize(r, c.r[0]) > 0) {
      got.push(c.r[0])
      return true
    }
    return false
  }
  try {
    cpu.call(fn | 1, [], STEPS)
  } catch {
    // arrêt : on garde ce qui a été chargé
  }
  return got.length >= 3 ? { tiles: got[0], map: got[1], pal: got[2] } : null
}

// Fonction du décor principal + variable des drapeaux de combat + fonction « scène de la carte ».
export function findDrawFn(r: Reader, tableStart: number): { fn: number; flagsVar: number; sceneFn: number | null; ids: number } | null {
  const rom = r.rom
  const cave = r.u32(tableStart + TABLE_CAVE * 20)
  for (let at = 0; at + 4 <= rom.length; at += 4) {
    if (r.u32(at) !== BASE + tableStart) continue
    const fn = functionStart(rom, BASE + at - 2, 0x400)
    if (fn === null) continue
    const ew = romLiterals(rom, fn, 300).filter((v) => v >>> 24 === 2)
    for (const a of ew) {
      const p = trace(rom, r, fn & ~1, a, FLAG_GROUDON, () => undefined, null, 0)
      if (p && p.tiles === cave && p.pal !== r.u32(tableStart + TABLE_CAVE * 20 + 16)) {
        // fonction « scène de la carte » : appel suivi de « lsl/lsr 24 ; cmp r0, #8 » (le switch sur 0..8)
        let sceneFn: number | null = null
        const o0 = (fn & ~1) & 0x1ffffff
        for (let o = o0; o < o0 + 0x600 && sceneFn === null; o += 2) {
          if (!(r.u16(o + 4) === 0x0600 && r.u16(o + 6) === 0x0e00 && r.u16(o + 8) === 0x2808)) continue
          const h = r.u16(o)
          const l = r.u16(o + 2)
          if ((h & 0xf800) === 0xf000 && (l & 0xf800) === 0xf800) sceneFn = (BASE + o + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)) & ~1
        }
        return { fn: fn & ~1, flagsVar: a, sceneFn, ids: 0 }
      }
    }
  }
  return null
}

export function extractBgVariants(r: Reader, trainers: TrainerData[]): BgVariants | null {
  const table = findBattleBgTable(r)
  const tt = findTrainerTable(r)
  if (!table || !tt || table.count < 10) return null
  const f = findDrawFn(r, table.start)
  if (!f || f.sceneFn === null) return null // Rouge Feu : pas de décors spéciaux
  const rom = r.rom
  const none = (): void => undefined
  const run = (flags: number, setup: (m: Memory) => void = none, scene = 0): BgParts | null => trace(rom, r, f.fn, f.flagsVar, flags, setup, f.sceneFn, scene)
  const parts = new Map<BgVariant, BgParts>()
  const add = (name: BgVariant, p: BgParts | null): void => {
    if (p) parts.set(name, p)
  }
  add('frontier', run(FLAG_LINK))
  add('groudon', run(FLAG_GROUDON))
  add('kyogre', run(FLAG_KYOGRE))
  add('rayquaza', run(FLAG_RAYQUAZA))
  BG_VARIANT_SCENES.forEach((name, scene) => {
    if (name) add(name, run(0, none, scene))
  })
  // dresseurs : la variable « adversaire A » est celle qui fait changer le résultat selon la fiche
  const base = tt.start - (trainers.length - tt.count) * TRAINER_SIZE
  const ew = romLiterals(rom, f.fn, 300).filter((v) => v >>> 24 === 2 && v !== f.flagsVar)
  const normal = run(FLAG_TRAINER)
  const trainerBg: Record<number, BgVariant> = {}
  for (const v of ew) {
    const found = new Map<string, { p: BgParts; ids: number[] }>()
    for (const t of trainers) {
      if (!t.cls) continue
      const p = run(FLAG_TRAINER, (m) => m.w16(v, t.id))
      if (!p || same(p, normal)) continue
      const k = `${p.tiles}:${p.pal}`
      const e = found.get(k) ?? { p, ids: [] }
      e.ids.push(t.id)
      found.set(k, e)
    }
    if (found.size === 0 || found.size > 3) continue
    // le décor du Maître a les tuiles de la scène « stade » (celles de Sidney) ; celui des chefs d'arène celles de l'intérieur
    const stadium = parts.get('sidney')?.tiles
    for (const { p, ids } of found.values()) {
      const name: BgVariant = p.tiles === stadium ? 'champion' : 'leader'
      parts.set(name, p)
      for (const id of ids) trainerBg[id] = name
    }
    break
  }
  void base
  const files: BattleBgFile[] = []
  const variants: BgVariant[] = []
  const entryFor = (name: BgVariant): number => (name === 'groudon' ? TABLE_CAVE : name === 'kyogre' ? TABLE_WATER : 8)
  for (const [name, p] of parts) {
    try {
      const e = table.start + entryFor(name) * ENTRY_SIZE_BG
      const out = renderBattleBgParts(r, p.tiles, p.map, r.u32(e + 8), r.u32(e + 12), p.pal)
      files.push({ name: `bg-v-${name}.png`, data: encodePng(240, 160, out.scene) })
      files.push({ name: `bg-wide-v-${name}.png`, data: encodePng(out.wideW, 112, out.wide) })
      variants.push(name)
    } catch {
      // décor illisible : ignoré
    }
  }
  return variants.length > 0 ? { files, variants, trainerBg } : null
}

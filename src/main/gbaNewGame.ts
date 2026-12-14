import type { Reader } from './gbaMaps'
import { engineOf, findMapTable, gameProfileOf } from './gbaMaps'
import { readMapEvents } from './gbaEvents'
import { buildTable, decodeGraph } from './gbaScripts'

// Script de nouvelle partie (EventScript_ResetAllMapFlags) : le jeu le lance une fois au début et il met les
// drapeaux qui CACHENT des PNJ (Prof. Chen dans Bourg Palette, Balls du labo...). Retrouvé par sa structure :
// une longue suite de setflag (0x29 + numéro 16 bits) dont le début est pointé par le code, puis setvar (0x16), fin (0x02).
// Émeraude finit par « call » (0x04) vers un 2e script qui plante les baies de départ (setberrytree 0x8A arbre, baie, stade).
export interface NewGameState {
  flags: number[]
  vars: Record<number, number>
  berries?: { tree: number; berry: number; stage: number }[] // baies plantées au départ (Émeraude), pour l'étape Baies
  start?: { group: number; index: number; x: number; y: number } // carte de départ (Émeraude : le camion)
}

const ROM_BASE = 0x08000000

function decodeAt(r: Reader, at: number, depth = 0): NewGameState | null {
  const flags: number[] = []
  const vars: Record<number, number> = {}
  const berries: NonNullable<NewGameState['berries']> = []
  let p = at
  for (let k = 0; k < 400; k++) {
    const op = r.u8(p)
    if (op === 0x29) {
      flags.push(r.u16(p + 1))
      p += 3
    } else if (op === 0x16) {
      vars[r.u16(p + 1)] = r.u16(p + 3)
      p += 5
    } else if (op === 0x8a && depth > 0) {
      berries.push({ tree: r.u8(p + 1), berry: r.u8(p + 2), stage: r.u8(p + 3) })
      p += 4
    } else if (op === 0x04 && depth === 0 && r.isPtr(r.u32(p + 1))) {
      const sub = decodeAt(r, r.off(r.u32(p + 1)), 1)
      if (!sub) return null
      flags.push(...sub.flags)
      Object.assign(vars, sub.vars)
      berries.push(...(sub.berries ?? []))
      p += 5
    } else if (op === 0x02 || op === 0x03) {
      if (depth > 0) return { flags, vars, berries }
      if (flags.length === 0) return null
      return berries.length > 0 ? { flags, vars, berries } : { flags, vars }
    } else return null // autre commande : ce n'est pas ce script
  }
  return null
}

function findResetScript(r: Reader): NewGameState | null {
  const rom = r.rom
  const starts: number[] = []
  for (let i = 0; i < rom.length - 60; i++) {
    if (rom[i] !== 0x29) continue
    let j = i
    let n = 0
    while (rom[j] === 0x29 && rom[j + 2] < 0x10) {
      j += 3
      n++
    }
    if (n >= 20) starts.push(i)
    if (n > 0) i = j - 1
  }
  if (starts.length === 0) return null
  // seul le début pointé par un mot de 32 bits (pool de constantes du code) est le vrai script
  const want = new Set(starts.map((s) => s + ROM_BASE))
  for (let o = 0; o + 4 <= rom.length; o += 4) {
    const v = rom.readUInt32LE(o)
    if (!want.has(v)) continue
    const st = decodeAt(r, v - ROM_BASE)
    if (st) return st
  }
  return null
}

// Carte où commence la partie quand ce n'est pas la chambre du joueur : le camion de déménagement d'Émeraude.
// Retrouvée par structure : une case de passage de cette carte lance un script qui demande le sexe du joueur
// (checkplayergender) puis fixe la sortie (setdynamicwarp) vers le village de départ. Le jeu y pose le joueur
// sans sortie ni position (WARP_ID_NONE, x = y = -1) : au centre de la carte.
export function findStartMap(r: Reader): NewGameState['start'] | null {
  if (engineOf(r) !== 'emerald') return null
  const home = gameProfileOf(r).home
  const t = findMapTable(r)
  if (!t) return null
  const table = buildTable('emerald')
  for (let g = 0; g < t.groups.length; g++)
    for (let i = 0; i < t.groups[g].length; i++) {
      const h = t.groups[g][i]
      if (g === home.group && i === home.index) continue
      const roots = readMapEvents(r, h).coords.map((c) => c.script).filter((s) => r.isPtr(s))
      if (roots.length === 0) continue
      const ops = [...decodeGraph(r, table, roots.map((s) => r.off(s))).scripts.values()].flat()
      if (!ops.some((o) => o.op === 'checkplayergender')) continue
      if (!ops.some((o) => o.op === 'setdynamicwarp' && o.args[0] === home.group && o.args[1] === home.index)) continue
      const layout = r.u32(h)
      if (!r.isPtr(layout)) continue
      const w = r.u32(r.off(layout))
      const hgt = r.u32(r.off(layout) + 4)
      return { group: g, index: i, x: Math.floor(w / 2), y: Math.floor(hgt / 2) }
    }
  return null
}

export function extractNewGame(r: Reader): NewGameState | null {
  const st = findResetScript(r)
  if (!st) return null
  const start = findStartMap(r)
  return start ? { ...st, start } : st
}

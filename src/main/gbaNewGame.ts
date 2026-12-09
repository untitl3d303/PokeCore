import type { Reader } from './gbaMaps'

// Script de nouvelle partie (EventScript_ResetAllMapFlags) : le jeu le lance une fois au début et il met les
// drapeaux qui CACHENT des PNJ (Prof. Chen dans Bourg Palette, Balls du labo...). Retrouvé par sa structure :
// une longue suite de setflag (0x29 + numéro 16 bits) dont le début est pointé par le code, puis setvar (0x16), fin (0x02).
export interface NewGameState {
  flags: number[]
  vars: Record<number, number>
}

const ROM_BASE = 0x08000000

function decodeAt(r: Reader, at: number): NewGameState | null {
  const flags: number[] = []
  const vars: Record<number, number> = {}
  let p = at
  for (let k = 0; k < 400; k++) {
    const op = r.u8(p)
    if (op === 0x29) {
      flags.push(r.u16(p + 1))
      p += 3
    } else if (op === 0x16) {
      vars[r.u16(p + 1)] = r.u16(p + 3)
      p += 5
    } else if (op === 0x02 || op === 0x03) {
      return flags.length > 0 ? { flags, vars } : null
    } else return null // autre commande : ce n'est pas ce script
  }
  return null
}

export function extractNewGame(r: Reader): NewGameState | null {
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

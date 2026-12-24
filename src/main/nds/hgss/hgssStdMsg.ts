// Banques de texte communes de HeartGold (la commande de script 0x1b6 rend l'une d'elles d'après son rang). La table
// est lue dans le code : table des commandes du code principal -> fonction de la commande -> valeur chargée en mémoire.
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { HGSS_COMMAND_COUNT } from './hgssScriptOps'

const ASK_BANK = 0x1b6

/** Table des commandes : la suite de `HGSS_COMMAND_COUNT` pointeurs de code (impairs) du code principal. */
function commandTable(code: Buffer): number {
  for (let o = 0, run = 0; o + 4 <= code.length; o += 4) {
    const v = code.readUInt32LE(o)
    run = v & 1 && v >>> 24 === 2 ? run + 1 : 0
    if (run === HGSS_COMMAND_COUNT) return o - (run - 1) * 4
  }
  throw new Error('table des commandes de script introuvable')
}

export function readStdMsgBanks(rom: NdsRom, code: Buffer): number[] {
  const fn = (code.readUInt32LE(commandTable(code) + ASK_BANK * 4) & ~1) >>> 0
  for (let id = 0; id < overlayCount(rom); id++) {
    const base = overlayAddress(rom, id)
    if (fn < base) continue
    const b = readOverlay(rom, id)
    const start = fn - base
    if (start + 64 > b.length || (b.readUInt16LE(start) & 0xfe00) !== 0xb400) continue // pas le début d'une fonction
    let count = 0
    for (let o = start; o < start + 60; o += 2) {
      const h = b.readUInt16LE(o)
      if ((h & 0xf800) === 0x2800 && (b.readUInt16LE(o + 2) & 0xff00) === 0xd300) count = h & 255 // cmp #n ; bcc
      if (!count || (h & 0xf800) !== 0x4800) continue
      const at = ((o + 4) & ~3) + (h & 255) * 4
      const table = at + 4 <= b.length ? b.readUInt32LE(at) - base : -1
      if (table >= 0 && table + count * 2 <= b.length) return Array.from({ length: count }, (_, i) => b.readUInt16LE(table + i * 2))
    }
  }
  throw new Error('banques de texte communes introuvables')
}

const cache = new WeakMap<NdsRom, number[]>()

/** Table de cette ROM, lue à la première demande (`code` = son code principal décompressé). */
export function stdMsgBanks(rom: NdsRom, code: Buffer): number[] {
  let banks = cache.get(rom)
  if (!banks) cache.set(rom, (banks = readStdMsgBanks(rom, code)))
  return banks
}

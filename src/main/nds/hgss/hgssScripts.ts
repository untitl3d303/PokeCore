// Lecture des scripts de HeartGold avec les outils de Platine : chaque commande est rendue sous le numéro de sa
// jumelle de Platine ; celles qui n'en ont pas gardent leur numéro, décalé de HGSS_OWN.
import type { Command } from '../gen4/gen4Scripts'
import { hgssExtraSizes, hgssParamSizes, hgssTwin } from './hgssScriptOps'

export const HGSS_OWN = 0x1000

/** Même rôle que `readCommand` de gen4Scripts, pour un fichier de HeartGold. */
export function readHgssCommand(b: Buffer, at: number): Command | null {
  if (at < 0 || at + 2 > b.length) return null
  const own = b.readUInt16LE(at)
  const sizes = hgssParamSizes(own)
  if (sizes === undefined) return null
  const args: number[] = []
  let o = at + 2
  const read = (list: string): boolean => {
    for (const s of list) {
      const n = Number(s)
      if (o + n > b.length) return false
      args.push(n === 4 ? b.readInt32LE(o) : b.readUIntLE(o, n))
      o += n
    }
    return true
  }
  if (!read(sizes) || !read(hgssExtraSizes(own, args[0] ?? 0))) return null
  return { at, cmd: hgssTwin(own) ?? HGSS_OWN + own, args, next: o }
}

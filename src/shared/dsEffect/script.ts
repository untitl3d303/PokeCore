// Script d'animation de combat DS -> liste de commandes (logique pure).
// Fichier : nombre de variantes (1er octet), puis pour chaque variante 14 positions de départ (la 1re est lue),
// puis le code. On suit tous les chemins (sauts compris) depuis le départ de la variante choisie.
import { ARG_COUNT, JUMP_ARG, STOPS } from './commands'

export interface EffectCmd {
  at: number // position dans le fichier
  op: number
  args: number[] // entiers signés 32 bits
  to?: number // saut : indice de la commande visée dans la liste
}

export interface EffectScript {
  variants: number
  code: EffectCmd[] // triées par position ; la suite d'une commande est la suivante de la liste
  start: number // indice de la 1re commande jouée
}

/** Variante hors limites : la 1re, comme le jeu. */
export function decodeEffectScript(b: Uint8Array, variant = 0): EffectScript {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const variants = b[0]
  const v = variant < variants ? variant : 0
  const start = dv.getUint32(4 + v * 0x38, true)
  const cmds = new Map<number, EffectCmd>()
  const jumps: [EffectCmd, number][] = []
  const todo = [start]
  while (todo.length) {
    let o = todo.pop()!
    while (!cmds.has(o)) {
      if (o + 2 > b.length) throw new Error(`script : fin de fichier à ${o}`)
      const op = dv.getUint16(o, true)
      const n = ARG_COUNT[op]
      if (n === undefined) throw new Error(`script : commande inconnue ${op} à ${o}`)
      const end = o + 2 + 4 * n
      if (end > b.length) throw new Error(`script : commande ${op} coupée à ${o}`)
      const args: number[] = []
      for (let i = 0; i < n; i++) args.push(dv.getInt32(o + 2 + 4 * i, true))
      const c: EffectCmd = { at: o, op, args }
      cmds.set(o, c)
      const j = JUMP_ARG[op]
      if (j !== undefined) {
        const target = end + args[j]
        jumps.push([c, target])
        todo.push(target)
      }
      if (STOPS.has(op)) break
      o = end
    }
  }
  const code = [...cmds.values()].sort((a, b) => a.at - b.at)
  const index = new Map(code.map((c, i) => [c.at, i]))
  for (const [c, target] of jumps) c.to = index.get(target)
  return { variants, code, start: index.get(start)! }
}

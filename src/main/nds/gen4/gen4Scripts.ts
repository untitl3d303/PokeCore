// Lecture des fichiers de scripts de la 4e génération : liste de départs (u32 relatifs, fin 0xFD13), puis commandes
// (numéro u16 + paramètres). Les sauts sont relatifs à la position qui suit le u32.
import { extraSizes, paramSizes } from './gen4ScriptOps'

const LIST_END = 0xfd13
const MOVE_END = 0xfe

export interface Command {
  at: number
  cmd: number
  args: number[]
  next: number
}

/** Positions de départ des scripts d'un fichier ; null si le fichier n'a pas cette forme. */
export function scriptEntries(b: Buffer): number[] | null {
  const out: number[] = []
  let first = b.length // sans marque de fin, la liste s’arrête au premier script
  for (let o = 0; o + 2 <= b.length; o += 4) {
    if (b.readUInt16LE(o) === LIST_END || (out.length > 0 && o === first)) return out
    if (o + 4 > b.length) return null
    const at = o + 4 + b.readInt32LE(o)
    if (at < 0 || at >= b.length) return null
    out.push(at)
    first = Math.min(first, at)
  }
  return null
}

/** Commande à la position `at` ; null si inconnue ou coupée par la fin du fichier. */
export function readCommand(b: Buffer, at: number): Command | null {
  if (at < 0 || at + 2 > b.length) return null
  const cmd = b.readUInt16LE(at)
  const sizes = paramSizes(cmd)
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
  if (!read(sizes) || !read(extraSizes(cmd, args[0] ?? 0))) return null
  return { at, cmd, args, next: o }
}

export const CMD_END = 0x02
export const CMD_GOTO = 0x16
export const CMD_CALL = 0x1a
export const CMD_RETURN = 0x1b
export const CMD_MOVE = 0x5e
const UNUSED_JUMPS = [0x17, 0x18, 0x19]
// Commande -> rang du paramètre qui porte le décalage d'un saut
const JUMP_ARG: Record<number, number> = { [CMD_GOTO]: 0, [CMD_CALL]: 0, 0x1c: 1, 0x1d: 1, 0xf1: 0, ...Object.fromEntries(UNUSED_JUMPS.map((c) => [c, 1])) }

/** Position visée par un saut (ou par une suite de mouvements), sinon null. */
export function jumpTarget(c: Command): number | null {
  const i = c.cmd === CMD_MOVE ? 1 : JUMP_ARG[c.cmd]
  return i === undefined ? null : c.next + c.args[i]
}

export const endsFlow = (cmd: number): boolean => cmd === CMD_END || cmd === CMD_GOTO || cmd === CMD_RETURN

/** Suite de mouvements (paires u16 action, u16 répétitions, fin 0xFE) ; null si elle ne finit pas. */
export function readMovements(b: Buffer, at: number): [number, number][] | null {
  const out: [number, number][] = []
  for (let o = at; o >= 0 && o + 4 <= b.length && out.length < 1000; o += 4) {
    const action = b.readUInt16LE(o)
    if (action === MOVE_END) return out
    out.push([action, b.readUInt16LE(o + 2)])
  }
  return null
}

export interface FileCheck {
  entries: number
  commands: number
  errors: string[] // commande inconnue, coupée, saut hors commande
}

/** Parcourt tout ce qui est atteignable depuis les départs d'un fichier et vérifie la forme. */
export function checkScriptFile(b: Buffer, read: (b: Buffer, at: number) => Command | null = readCommand): FileCheck | null {
  const entries = scriptEntries(b)
  if (!entries) return null
  const errors: string[] = []
  const seen = new Map<number, Command>()
  const targets: number[] = [...entries]
  const todo = [...entries]
  while (todo.length) {
    let at = todo.pop()!
    while (!seen.has(at)) {
      const c = read(b, at)
      if (!c) {
        errors.push(`illisible à ${at.toString(16)} (commande ${at + 2 <= b.length ? b.readUInt16LE(at).toString(16) : '?'})`)
        break
      }
      seen.set(at, c)
      const t = jumpTarget(c)
      if (t !== null) {
        if (c.cmd === CMD_MOVE) {
          if (!readMovements(b, t)) errors.push(`mouvements sans fin à ${t.toString(16)}`)
        } else {
          targets.push(t)
          todo.push(t)
        }
      }
      if (endsFlow(c.cmd)) break
      at = c.next
    }
  }
  // chaque saut tombe sur un début de commande, et deux commandes ne se chevauchent pas
  const sorted = [...seen.values()].sort((x, y) => x.at - y.at)
  for (let i = 1; i < sorted.length; i++) if (sorted[i].at < sorted[i - 1].next) errors.push(`chevauchement à ${sorted[i].at.toString(16)}`)
  for (const t of targets) if (!seen.has(t)) errors.push(`saut hors commande ${t.toString(16)}`)
  return { entries: entries.length, commands: seen.size, errors }
}

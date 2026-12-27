// Paramètres d'une commande de script, déduits du code qui l'exécute : on suit la fonction Thumb pas à pas sans rien
// calculer d'autre que le curseur de lecture du script (champ 0x20 de la machine à scripts, reçue dans r0).
// Lire un octet au curseur = un paramètre ; avancer le curseur = sa taille ; y écrire autre chose = un saut ou une fin.
import type { CodeMemory } from './gen5Code'
import { CommandReader, WithReturn, type Outcome } from './gen5CommandReader'

/** u8/u16/u32 : valeur ; any : valeur ou variable ; var : variable. */
export type ArgKind = 'u8' | 'u16' | 'u32' | 'any' | 'var'

export interface CommandShape {
  args: ArgKind[]
  size: number // octets des paramètres
  refs: { arg: number; code: boolean }[] // distance comptée depuis la fin du paramètre ; code : le script y saute
  next: boolean // le script peut continuer à la commande suivante
  call: boolean // le saut garde l'endroit où revenir
  calls: [fn: number, first: number][] // appels avec un premier nombre connu, hors lecture du script
  problems: string[]
}

const KINDS: Record<number, ArgKind> = { 1: 'u8', 2: 'u16', 4: 'u32' }

export function readCommandShape(mem: CodeMemory, handler: number): CommandShape {
  const code = new WithReturn(mem) as unknown as CodeMemory
  const follow = (precise: boolean): [CommandReader, Outcome[]] => {
    const r = new CommandReader(code, precise)
    return [r, r.run(handler & ~1, [{ t: 'vm', off: 0 }], new Map(), 0, 'next', 0)]
  }
  let [reader, ends] = follow(true)
  if (reader.problems.size) [reader, ends] = follow(false)
  const spots = [...reader.sizes].sort((x, y) => x[0] - y[0])
  const size = spots.reduce((n, [, s]) => n + s, 0)
  const problems = [...reader.problems]
  if (!ends.length) problems.push('aucune fin')
  let at = 0
  for (const [spot, s] of spots) {
    if (spot !== at) problems.push(`trou au paramètre ${spot}`)
    at = spot + s
  }
  // Un chemin peut finir plus tôt (personnage introuvable...) : il laisse le script au milieu, le jeu ne le prend pas.
  const wrong = ends.filter((e) => e.cursor !== size)
  if (wrong.length === ends.length || wrong.some((e) => e.cursor > size)) problems.push(`curseur à ${wrong.map((e) => `${e.cursor}${e.flow === 'next' ? '' : ' ' + e.flow}`).join(', ')} au lieu de ${size}`)
  const refs = [...reader.refs].map(([spot, ref]) => {
    const arg = spots.findIndex(([o]) => o === spot)
    if (ref.base !== spot + 4) problems.push(`distance comptée depuis ${ref.base}`)
    return { arg, code: ref.code }
  })
  return {
    args: spots.map(([o, s]) => (s === 2 ? reader.variables.get(o) ?? 'u16' : KINDS[s] ?? 'u8')),
    size,
    refs,
    next: ends.some((e) => e.flow === 'next') || (reader.saved && refs.some((x) => x.code)),
    call: reader.saved && refs.some((x) => x.code),
    calls: [...reader.calls.values()],
    problems
  }
}

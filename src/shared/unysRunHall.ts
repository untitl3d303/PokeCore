// Galerie Concorde : les mots que le joueur y écrit, gardés dans la partie lettre par lettre (une variable chacune).
import type { SinnohOp } from './sinnohRun/types'

/** Numéros de la ROM : nom de la galerie, titre du joueur, son expression, ce qu'il dit sous le coup de l'émotion. */
export const HALL_WORD = { name: 0, title: 1, phrase: 2, feeling: 3 } as const
const LENGTH: Record<number, number> = { 0: 10, 1: 10, 2: 8, 3: 8 }
const FIRST = 0x7e10
const ROOM = 16

export function hallWord(vars: Record<number, number>, word: number): string {
  const codes = Array.from({ length: ROOM }, (_, i) => vars[FIRST + word * ROOM + i] ?? 0)
  const end = codes.indexOf(0)
  return String.fromCharCode(...codes.slice(0, end < 0 ? ROOM : end))
}

export function keepHallWord(vars: Record<number, number>, word: number, text: string): void {
  const kept = text.trim().slice(0, LENGTH[word] ?? 8)
  for (let i = 0; i < ROOM; i++) {
    if (i < kept.length) vars[FIRST + word * ROOM + i] = kept.charCodeAt(i)
    else delete vars[FIRST + word * ROOM + i]
  }
}

export const unysHallOp: SinnohOp = async (op, a, c) => {
  switch (op) {
    case 'u_hallname': { // mot à écrire ; annulé : il reste comme avant
      c.decision()
      const typed: string[] = []
      await c.host.ds?.('hallname', a[0], typed)
      if (typed[0]?.trim()) keepHallWord(c.vars, a[0], typed[0])
      return true
    }
    case 'u_hallword': { // emplacement, mot, puis ce qu'on dit si rien n'est écrit : le joueur, ou le nom du lieu
      const word = hallWord(c.vars, a[1])
      c.state.buffers[a[0]] = word || (a[1] === HALL_WORD.title ? c.textAt(a[2]) : a[1] === HALL_WORD.name ? c.textAt(a[3]) : '...')
      return true
    }
  }
  return null
}

// Noigrumes et Fargas (HeartGold) : instructions « ds » jouées par runScript.
import { todayNumber } from '../dailyFlags'
import {
  APRICORN_COUNT, APRICORN_FIRST_DS, apricornRoom, apricornTreeOfFlag, clearKurt, countChoices, KURT_BALLS,
  KURT_COLOR_VAR, KURT_COUNT_VAR, kurtNewDay, orderKurt, pickTree
} from '../johtoApricorns'
import { itemFromDs } from '../sinnohItems'
import type { SinnohOp } from './types'

const TALKED = 0x800f // personnage à qui l'on parle
const item = (color: number): number => itemFromDs(APRICORN_FIRST_DS + color)

export const johtoOp: SinnohOp = async (op, a, c) => {
  const { vars, host, flags } = c
  const num = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const today = (): number => host.today?.() ?? todayNumber()
  const talked = (): ReturnType<typeof apricornTreeOfFlag> => apricornTreeOfFlag(host.objectFlag?.(vars[TALKED] ?? 0) ?? 0)
  switch (op) {
    case 'dsapripick': { // secoue l'arbre : 1 s'il avait un fruit
      const t = talked()
      const ok = !!t && pickTree(vars, t.tree, today())
      vars[a[0]] = ok ? 1 : 0
      if (ok) await host.ds?.('apritree', vars[TALKED] ?? 0) // l'écran montre l'arbre vide
      return true
    }
    case 'dsapricolor': vars[a[0]] = talked()?.color ?? 0; return true
    case 'dsaprigive': { // couleur, nombre, réponse : 0 si la couleur est pleine
      const color = num(a[0])
      const count = num(a[1])
      const ok = color < APRICORN_COUNT && apricornRoom(await story('countitem', [item(color)]), count)
      if (ok) await story('additem', [item(color), count])
      vars[a[2]] = ok ? 1 : 0
      return true
    }
    case 'dsapritotal': {
      let total = 0
      for (let i = 0; i < APRICORN_COUNT; i++) total += await story('countitem', [item(i)])
      vars[a[0]] = total
      return true
    }
    case 'dskurtcount':
      kurtNewDay(vars, flags, today())
      vars[a[0]] = vars[KURT_COUNT_VAR] ?? 0
      return true
    case 'dskurtball': vars[a[0]] = KURT_BALLS[vars[KURT_COLOR_VAR] ?? 0] ?? KURT_BALLS[0]; return true
    case 'dskurtclear': clearKurt(vars); return true
    case 'dskurtorder': { // a[0] : nom du premier Noigrume ; couleur puis nombre, annulables
      if (!host.choose) return true
      const held: [number, number][] = []
      for (let i = 0; i < APRICORN_COUNT; i++) {
        const n = await story('countitem', [item(i)])
        if (n > 0) held.push([i, n])
      }
      if (!held.length) return true
      c.decision()
      const pick = held[await host.choose(held.map(([i, n]) => `${c.textAt(a[0] + i)} x${n}`), true)]
      if (!pick) return true
      const counts = countChoices(pick[1])
      const count = counts[await host.choose(counts.map((n) => `x${n}`), true)]
      if (!count || !(await story('removeitem', [item(pick[0]), count]))) return true
      orderKurt(vars, pick[0], count, today())
      return true
    }
  }
  return null
}

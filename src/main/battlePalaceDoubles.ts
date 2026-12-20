// Palais en combat double : chaque monstre en jeu choisit seul son attaque selon sa nature (comme en simple, battlePalace.ts) et vise au
// hasard l'un des deux adversaires en vie ; commande complète de la place « move 1 2, move 3 1 ».
import type { Side } from '@pkmn/sim'
import type { PalaceTable } from '@shared/palace'
import { defaultLoc, needsTarget, type Slot } from './battleDoubles'
import { gameDex } from './gameData'
import { palaceMove, type PalaceFlags, type PalaceRequestMove } from './battlePalace'
import type { SimMon } from './simTypes'

interface PalaceMoveReq extends PalaceRequestMove {
  pp?: number
  disabled?: boolean
  target?: string
}

const alive = (p: SimMon | null | undefined): p is SimMon => !!p && !p.fainted && p.hp > 0

// `own` : camp qui choisit, `other` : camp d'en face. `unable` : monstres qui n'arrivent pas à utiliser le groupe tiré (recharge forcée, sans cible).
export function palaceDoublesCommand(
  active: { moves: PalaceMoveReq[] }[] | undefined,
  own: Side,
  other: Side,
  table: PalaceTable,
  flags: PalaceFlags,
  usable: (m: PalaceMoveReq) => boolean,
  rng: () => number,
  aiSkill: number
): { cmd: string; unable: SimMon[] } {
  const cmds: string[] = []
  const unable: SimMon[] = []
  const all = [...own.active, ...other.active]
  for (let s = 0; s < 2; s++) {
    const mon = own.active[s]
    const moves = active?.[s]?.moves ?? []
    const foes = other.active.map((p, i) => ({ p, slot: i as Slot })).filter((o) => alive(o.p))
    if (!alive(mon) || moves.length === 0 || foes.length === 0) {
      cmds.push('pass')
      continue
    }
    const tgt = foes[Math.floor(rng() * foes.length)]
    const c = palaceMove(table, mon, tgt.p, moves, moves.map(usable), flags.isLow(mon, all), rng, aiSkill)
    if (!c) {
      cmds.push('move 1')
      continue
    }
    if (c.unable) {
      mon.addVolatile('mustrecharge')
      unable.push(mon)
      cmds.push('move 1') // recharge : pas de cible
      continue
    }
    const m = moves[c.index]
    const target = m.target ?? gameDex.moves.get(m.id ?? m.move).target
    const loc = needsTarget(target) ? ` ${target !== 'adjacentAlly' && target !== 'adjacentAllyOrSelf' ? tgt.slot + 1 : defaultLoc(target, s as Slot)}` : ''
    cmds.push(`move ${c.index + 1}${loc}`)
  }
  return { cmd: cmds.join(', '), unable }
}

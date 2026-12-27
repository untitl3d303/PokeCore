// Scripts d'Unys, Arbre Creux : changements de salle et d'étage, combats, et ce que la partie garde de la descente
// (variables TREE). Ce qui se tire de la graine se demande à la partie (main/unysTreeHost).
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_TRAINER } from './unysFlags'
import { PWT_ASK, PWT_ENGINE, UNYS_PWT } from './unysPwt'
import { unysStageOp } from './unysRunStage'
import { commitUnys, unysState } from './unysState'
import { nextRoom, TREE, TREE_ASK, treeKeep, treeState, UNYS_TREE } from './unysTree'

const LANDING = 7 // zone, origine x et y, groupe, carte, x, y
const [FLOOR_SPOT, HALL_SPOT, NEAR_HALL] = [20, 21, 4] // rang des cases ; secteurs par la première porte
const ARRIVAL = 4 // « sens » d'un retour au hall
const NEW_FRAME = 255
const WHITE = 22
const FIRST_ACTOR = 176 // habitant du dresseur de la place 0
const KIND_LOOKS: Record<number, number> = { 50: 2, 51: 1 } // infirmière, médecin
const FACING = ['up', 'down', 'left', 'right']

export const unysTreeOp: SinnohOp = async (op, a, c) => {
  if (op === 'u_treespot') return true // marque lue par la carte : dresseur de l'arbre qui guette
  if (op !== 'u_tree') return null
  const { vars, host } = c
  const [cmd, ...v] = a
  const value = (n: number): number => (n >= 0x4000 ? vars[n] ?? 0 : n)
  const ask = async (...args: number[]): Promise<number> => {
    const [kind, ...rest] = args
    return (await host.story?.(UNYS_TREE, [kind, ...treeState(vars), ...rest])) ?? 0
  }
  const keep = async (): Promise<void> => void (await host.story?.(UNYS_PWT, [PWT_ASK.keep, ...treeKeep(vars)]))
  const set = (out: number, n: number): true => {
    if (out >= 0x4000) vars[out] = n & 0xffff
    return true
  }
  const talked = (): number => vars[0x800f] ?? 0
  const slot = (): number => talked() - FIRST_ACTOR
  const info = (i: number, arg = 0): Promise<number> => ask(TREE_ASK.info, i, arg)

  /** Passage dans une autre salle : la partie garde d'abord la descente, la carte est faite d'après elle. */
  const go = async (table: number[], rank: number, facing: string, at?: { x: number; y: number }): Promise<void> => {
    const [zone, ox, oy, group, map, x, y] = table.slice(rank * LANDING, (rank + 1) * LANDING)
    if (!zone) return
    await keep()
    await unysStageOp('u_leave', [zone, ox, oy], c)
    await host.ds?.('prewarp')
    await c.warp?.({ kind: 'warpstay', group, map, warpId: NEW_FRAME, x: at?.x ?? x, y: at?.y ?? y })
    await host.ds?.('arrive', facing)
    await unysStageOp('u_arrived', [], c)
  }

  switch (cmd) {
    case 127: case 130: return set(v[1], talked())
    case 721: return set(v[0], vars[TREE.progress] ?? 0)
    case 1001: { // [sens, cases]
      const [dir, ...table] = v
      const d = value(dir)
      if (d === ARRIVAL) {
        const area = await info(20)
        await go(table, HALL_SPOT + (area <= NEAR_HALL ? 0 : 1), 'down')
      } else {
        vars[TREE.room] = nextRoom(vars[TREE.room] ?? 0, d)
        await go(table, (await ask(TREE_ASK.kind, vars[TREE.room])) * 4 + d, FACING[d])
      }
      return true
    }
    case 1003: { // nouvelle descente
      for (let k: number = TREE.seedLo; k < TREE.beaten + 16; k++) if (k !== TREE.progress) delete vars[k]
      vars[TREE.seedLo] = Math.floor(Math.random() * 0x10000)
      vars[TREE.seedHi] = Math.floor(Math.random() * 0x10000)
      const money = await ask(TREE_ASK.money)
      vars[TREE.moneyLo] = money & 0xffff
      vars[TREE.moneyHi] = money >>> 16
      await keep()
      return true
    }
    case 1004: return set(v[0], await info(6))
    case 1005: {
      const [floor, ...table] = v
      vars[TREE.floor] = value(floor)
      vars[TREE.room] = 0
      await go(table, FLOOR_SPOT, 'down')
      return true
    }
    case 1006: return set(v[0], await info(20))
    case 1007: { // combat contre le dresseur à qui l'on parle
      vars[TREE.fighting] = slot() + 1
      c.decision()
      await commitUnys(c)
      await keep()
      const cls = await ask(TREE_ASK.cls, slot())
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + PWT_ENGINE + cls, undefined, true) : true
      vars[TREE.fighting] = 0
      c.state.result = won ? 1 : 0
      await keep()
      return true
    }
    case 1008: return set(v[0], await info(22))
    case 1009: { // [habitant, vaincu]
      const s = value(v[0]) - FIRST_ACTOR
      const k = TREE.beaten + (await info(6)) * 2 + (s >> 4)
      vars[k] = value(v[1]) ? (vars[k] ?? 0) | (1 << (s & 15)) : (vars[k] ?? 0) & ~(1 << (s & 15))
      await keep()
      return true
    }
    case 1010: return set(v[0], await info(23))
    case 1011: return set(v[1], await ask(TREE_ASK.won, value(v[0]) - FIRST_ACTOR))
    case 1012: return set(v[0], await ask(TREE_ASK.line, slot()))
    case 1013: return set(v[0], KIND_LOOKS[await ask(TREE_ASK.speaker, slot())] ?? 0)
    case 1014: case 1015: {
      const rank = await ask(TREE_ASK.special, value(v[0]))
      const k = rank < 16 ? TREE.flagsLo : TREE.flagsHi
      const bit = 1 << (rank & 15)
      if (cmd === 1014) return set(v[1], (vars[k] ?? 0) & bit ? 1 : 0)
      vars[k] = value(v[1]) ? (vars[k] ?? 0) | bit : (vars[k] ?? 0) & ~bit
      await keep()
      return true
    }
    case 1017: return set(v[0], await ask(TREE_ASK.goalFloor))
    case 1018: return set(v[1], await ask(TREE_ASK.cls, -1, value(v[0])))
    case 1019: vars[TREE.progress] = value(v[0]); await keep(); return true
    case 1020: return set(v[0], vars[TREE.inChallenge] ?? 0)
    case 1021: vars[TREE.inChallenge] = value(v[0]); await keep(); return true
    case 1022: return set(v[1], await ask(TREE_ASK.trainer, value(v[0]) - FIRST_ACTOR))
    case 1023: return set(v[0], WHITE)
    case 1024: return set(v[2], await info(value(v[0]), value(v[1])))
    case 1026: return set(v[1], await ask(TREE_ASK.target, value(v[0]) - FIRST_ACTOR))
    case 1027: return set(v[1], await ask(TREE_ASK.speaker, slot(), value(v[0]) ? 1 : 2))
    case 1028: return set(v[0], await ask(TREE_ASK.roomPeople))
    case 1029: return set(v[0], await ask(TREE_ASK.earned))
    case 1030: { // ascenseur : la salle se refait, le passage du haut est libre
      const table = v.slice(1)
      const p = host.playerPos?.()
      await host.fade?.(1)
      await go(table, (await ask(TREE_ASK.kind, vars[TREE.room] ?? 0)) * 4, 'up', p)
      await host.fade?.(0)
      unysState(c).dark = false
      return true
    }
    case 1031: { // l'argent gagné en route est repris : son montant va dans l'emplacement demandé
      const taken = await ask(TREE_ASK.take)
      c.state.buffers[value(v[0])] = String(taken)
      return true
    }
  }
  return true
}

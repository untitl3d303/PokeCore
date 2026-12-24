// Plants de baies : le script du jeu lit et change le plant à qui l'on parle. L'état est gardé par le processus
// principal (main/sinnohBerries), demandé par l'histoire « berry » : [action, plant, valeur].
import { BERRY_ASK, BERRY_COUNT, FIRST_BERRY_DS, FIRST_MULCH_DS } from '../sinnohBerries'
import { itemFromDs } from '../sinnohItems'
import { fillDs } from '../sinnohOps'
import type { SinnohOp } from './types'

export const berriesOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsberry')) return null
  const { state, vars, host } = c
  const num = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (action: number, value = 0): Promise<number> => (await host.story?.('berry', [action, state.berryPatch ?? -1, value])) ?? 0
  // la carte suit tout de suite ce qui vient de changer
  const change = async (action: number, value = 0): Promise<void> => {
    await story(action, value)
    await host.ds?.('berries')
  }
  switch (op) {
    case 'dsberryat': state.berryPatch = a[0]; return true
    case 'dsberry': { // a : action, argument (variable de sortie pour les lectures, valeur sinon)
      const [action, arg] = a
      if (action <= BERRY_ASK.yield) vars[arg] = await story(action)
      else if (action === BERRY_ASK.water) {
        if (num(arg) === 0) await change(action)
      } else await change(action, num(arg))
      return true
    }
    case 'dsberrypocket': vars[a[1]] = num(a[0]) === 4 ? await story(BERRY_ASK.hasBerry) : 0; return true
    case 'dsberryname': { // a : emplacement, texte de la première baie, objet
      const berry = num(a[2]) - FIRST_BERRY_DS
      state.buffers[a[0]] = berry >= 0 && berry < BERRY_COUNT ? c.textAt(a[1] + berry) : '...'
      return true
    }
    case 'dsberrybag': { // a : poche (0 paillis, 1 baies), puis le nom de chaque objet proposable
      const first = a[0] === 0 ? FIRST_MULCH_DS : FIRST_BERRY_DS
      const list: { ds: number; label: string }[] = []
      for (let i = 0; i + 1 < a.length; i++) {
        const qty = (await host.story?.('countitem', [itemFromDs(first + i)])) ?? 0
        if (qty > 0) list.push({ ds: first + i, label: `${fillDs(c.textAt(a[i + 1]), state).replace(/\n+/g, ' ')} x${qty}` })
      }
      state.berryPick = 0
      if (!list.length || !host.choose) return true
      c.decision()
      const at = await host.choose(list.map((e) => e.label), true)
      state.berryPick = list[at]?.ds ?? 0
      return true
    }
    case 'dsberrypicked': vars[a[0]] = state.berryPick ?? 0; return true
  }
  return null
}

// Comptoir des jus du Dôme : instructions « joathlonlabel / joathlondrink ».
import type { SinnohOp } from './types'

const TYPE_VAR = 0x8fe3 // temporaire : rang du nom du goût

export const johtoJuiceOp: SinnohOp = async (op, a, c) => {
  if (op !== 'joathlonlabel' && op !== 'joathlondrink') return null
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  if (op === 'joathlonlabel') { // [étagère, réponse jus, réponse prix, réponse base]
    const juice = await story('johtojuicestand', [value(a[0])])
    const info = (what: number): Promise<number> => story('johtojuiceinfo', [juice, what])
    vars[a[1]] = juice
    vars[TYPE_VAR] = await info(0)
    vars[a[2]] = await info(1)
    vars[a[3]] = await info(4)
    state.buffers[2] = String(vars[a[2]])
    state.buffers[3] = String(await info(2))
    state.buffers[4] = String(await info(3))
    return true
  }
  // [jus, réponse : 1 bu, 0 renoncé]
  c.decision()
  const slot = (await host.ds?.('juicepick')) ?? -1
  vars[a[1]] = slot < 0 ? 0 : await story('johtojuicedrink', [value(a[0]), slot])
  return true
}

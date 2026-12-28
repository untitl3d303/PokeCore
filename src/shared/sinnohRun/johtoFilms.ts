// Films, studio photo, murs et ascenseurs de Johto : déroulement.
import type { SinnohOp } from './types'

export const johtoFilmsOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('jf_')) return null
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  if (op === 'jf_legend') {
    c.decision()
    await c.host.ds?.('jfLegend', a[0])
  } else if (op === 'jf_road') await c.host.ds?.('jfRoad', a[0], c.textAt(a[1]))
  else if (op === 'jf_elevator') await c.host.ds?.('jfElevator', value(a[1]))
  return true
}

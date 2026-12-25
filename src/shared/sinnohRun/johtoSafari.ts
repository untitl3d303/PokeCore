// Parc Safari de Johto : instructions « josafari... » (écrites par nds/hgss/ops/safari).
import { PHONE } from '../johtoPhone'
import { pronounOf } from '../pronoun'
import { onPhone } from './johtoPhone'
import { sinnohFlag } from '../sinnohFlags'
import type { SinnohOp } from './types'

export const SAFARI_CHANGED = sinnohFlag(0x99d) // drapeau lu par le script : « le Parc se transforme »

export const johtoSafariOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('josafari')) return null
  const { vars, host, flags } = c
  const story = async (name: string, args: number[] = []): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'josafari': await story('johtosafari', [a[0], a[1]]); return true
    case 'josafarichallenge': vars[a[1]] = await story('johtosafarichallenge', [a[0]]); return true
    case 'josafariigt': await story('johtosafarimark'); return true
    case 'josafaricall': // Baoba au bout du fil : numéro 24, appel demandé par l'histoire
      if (vars[0x8004] === 24 && vars[0x8005] === 2) await onPhone(c, PHONE.baoba, () => c.show(c.textAt(a[0] + pronounOf(host)))) // répliques par paire
      return true
    case 'josafaricustom': { // a = [remplacer ?, où ?, « échanger », « ordre », « retour », premier nom de zone]
      if (!host.choose) return true
      c.decision()
      const [swapWith, where, replaceLabel, moveLabel, back, names, warn] = a
      const name = (area: number): string => c.textAt(names + area)
      for (;;) {
        const areas: number[] = []
        for (let i = 0; i < 6; i++) areas.push(await story('johtosafariarea', [i]))
        const labels = areas.map((area, i) => `${i + 1}. ${name(area)}`)
        const slot = await host.choose([...labels, c.textAt(back)], true)
        if (slot < 0 || slot >= 6) return true
        const action = await host.choose([c.textAt(replaceLabel), c.textAt(moveLabel), c.textAt(back)], true)
        if (action === 0) {
          await c.show(c.textAt(swapWith))
          const area = await host.choose(Array.from({ length: 12 }, (_, n) => name(n)), true)
          if (area < 0) continue
          if (area !== areas[slot] && (await story('johtosafariblocks', [slot]))) { // les Blocs posés seront retirés
            await c.show(c.textAt(warn))
            if (!(await host.yesNo())) continue
          }
          if (await story('johtosafarireplace', [slot, area])) flags.add(SAFARI_CHANGED)
        } else if (action === 1) {
          await c.show(c.textAt(where))
          const other = await host.choose(labels, true)
          if (other >= 0 && (await story('johtosafariswap', [slot, other]))) flags.add(SAFARI_CHANGED)
        }
      }
    }
  }
  return null
}

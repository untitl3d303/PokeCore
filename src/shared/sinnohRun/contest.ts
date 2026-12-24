// Scripts : Boîte Mode (les règles et la partie sont côté jeu, main/sinnohContest).
import { itemFromDs } from '../sinnohItems'
import type { SinnohOp } from './types'

export const fashionOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsacc') && !op.startsWith('dsback')) return null
  const { vars, host } = c
  const num = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[] = []): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'dsaccadd': await story('accadd', [num(a[0]), num(a[1])]); return true
    case 'dsaccfit': vars[a[2]] = await story('accfit', [num(a[0]), num(a[1])]); return true
    case 'dsaccremove': await story('accremove', [num(a[0]), num(a[1])]); return true
    case 'dsbackadd': await story('backadd', [num(a[0])]); return true
    case 'dsbackhas': vars[a[1]] = await story('backhas', [num(a[0])]); return true
    case 'dsaccmassage': vars[a[0]] = await story('accmassage'); return true
    case 'dsaccshop': { // a : textes des accessoires, textes des objets, puis (accessoire, baie DS, quantité)
      if (!host.choose) return true
      for (;;) {
        const rows: { id: number; item: number; count: number; label: string }[] = []
        for (let i = 2; i + 2 < a.length; i += 3) {
          const [id, ds, count] = a.slice(i, i + 3)
          if (await story('accfit', [id, 1])) rows.push({ id, item: itemFromDs(ds), count, label: `${c.textAt(a[0] + id)} : ${count} ${c.textAt(a[1] + ds)}` })
        }
        if (!rows.length) return true
        c.decision()
        const row = rows[await host.choose(rows.map((r) => r.label), true)]
        if (!row) return true
        if ((await story('countitem', [row.item])) < row.count) continue // pas assez de baies : la liste revient
        if (!(await host.yesNo())) continue
        await story('removeitem', [row.item, row.count])
        await story('accadd', [row.id, 1])
        await c.show(c.textAt(a[0] + row.id))
      }
    }
  }
  return null
}

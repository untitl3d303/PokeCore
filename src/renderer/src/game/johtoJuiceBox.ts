// Boîte Noigrume de HeartGold : écran et textes de la ROM, menus du jeu par-dessus.
import { tr } from '@shared/lang/tr'
import type { JuiceView } from '@shared/johtoJuice'
import { livePage } from './marshViews'

type Scene = Parameters<typeof livePage>[0]

export interface JuiceDeps {
  say: (text: string) => Promise<void>
  choose: (options: string[]) => Promise<number> // -1 = annulé
  pickParty: (hint: string) => Promise<number>
}

export async function openJuiceBox(scene: Scene, d: JuiceDeps): Promise<void> {
  const page = livePage(scene)
  const ask = (op: string, a = 0): Promise<JuiceView | null> => window.api.johtoJuice(op, a).catch((e) => (console.error('[johto] jus', e), null))
  try {
    let view = await ask('view')
    while (view) {
      await page.show(view.png)
      const actions: { label: string; op: string; a?: number }[] = []
      if (view.shaker) view.stock.forEach((n, color) => n > 0 && actions.push({ label: `${view!.names[color]} (${n})`, op: 'add', a: color }))
      if (view.servings) actions.push({ label: view.labels.taste, op: 'taste' }, { label: view.labels.use, op: 'use' })
      actions.push({ label: tr('Performances', 'Performance'), op: 'stars' }, { label: view.labels.close, op: '' })
      await d.say(view.message)
      const pick = actions[await d.choose(actions.map((x) => x.label))]
      if (!pick?.op) return
      let a = pick.a ?? 0
      if (pick.op === 'use' || pick.op === 'stars') {
        a = await d.pickParty(tr('À quel monstre ?', 'Which one?'))
        if (a < 0) continue
      }
      const next = await ask(pick.op, a)
      if (!next) return
      if (pick.op === 'use' || pick.op === 'stars') {
        await page.show(next.png)
        await d.say(pick.op === 'use' ? next.message : tr('Performances du jour.', 'Today’s performance.'))
        view = await ask('view')
      } else {
        view = next
      }
    }
  } finally {
    page.close()
  }
}

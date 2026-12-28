// Pokéathlon : instructions « joathlon... » (écrites par nds/hgss/ops/athlon).
import { tr } from '../lang/tr'
import type { SinnohOp } from './types'

const CLOSED = (): string[] => [
  tr('Les épreuves ne sont pas encore prêtes.\nReviens plus tard !', 'The events aren’t ready yet.\nPlease come back later!')
]

export const johtoAthlonOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('joathlon')) return null
  const { vars, host } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'joathlonclosed': await c.show(CLOSED()[a[0]] ?? CLOSED()[0]); return true
    case 'joathlonpoints': { // [code, nombre, réponse]
      const r = await story('johtoathlonpoints', [a[0], value(a[1])])
      if (a[0] === 3) vars[a[2]] = r
      return true
    }
    case 'joathlonrecord': vars[a[1]] = await story('johtoathlonrecord', [value(a[0])]); return true
    case 'joathlonrecadd': await story('johtoathlonrecadd', [a[0], value(a[1])]); return true
    case 'joathlonleft': { // reste-t-il un prix du jour ? [réponse, Dex national]
      const national = value(a[1])
      let left = 0
      for (let rank = 0; rank < 12 && !left; rank++)
        if ((await story('johtoathlonprize', [national, rank, 0])) && !(await story('johtoathlonprize', [national, rank, 2]))) left = 1
      vars[a[0]] = left
      return true
    }
    case 'joathloncardcount': vars[a[0]] = await story('johtoathloncards', []); return true
    case 'joathloncards': { // vente des Cartes Mémo : le lot de six en cours
      c.decision()
      for (;;) {
        const offers: { card: number; name: string; price: number }[] = []
        for (let rank = 0; rank < 6; rank++) {
          const item = await story('johtoathloncard', [rank, 0])
          if (!item) continue
          const card = await story('johtoathloncard', [rank, 2])
          offers.push({ card, price: await story('johtoathloncard', [rank, 1]), name: (await host.name?.('item', item)) ?? '...' })
        }
        if (!offers.length) return true
        const points = await story('johtoathlonpoints', [0, 0])
        await c.show(tr(`Tu as ${points} points.\nQuelle carte veux-tu ?`, `You have ${points} points.\nWhich card would you like?`))
        const labels = [...offers.map((o) => `${o.name} : ${o.price}`), tr('Retour', 'Back')]
        const offer = offers[(await host.ds?.('athlonpick', labels)) ?? -1]
        if (!offer) return true
        const bought = await story('johtoathlonbuycard', [offer.card])
        await c.show(bought === 1 ? tr(`Tu reçois : ${offer.name} !`, `You got: ${offer.name}!`) : tr('Tu n’as pas assez de points.', 'You don’t have enough points.'))
      }
    }
    case 'joathlondata': await host.ds?.('athlonboard', 'data', value(a[0])); return true
    case 'joathlonboard': await host.ds?.('athlonboard', a[0] === 1 ? 'medals' : 'courses', 0); return true
    case 'joathlonshop': {
      const national = value(a[0])
      c.decision()
      for (;;) {
        const offers: { rank: number; item: number; name: string; price: number }[] = []
        for (let rank = 0; rank < 12; rank++) {
          const item = await story('johtoathlonprize', [national, rank, 0])
          if (!item || (await story('johtoathlonprize', [national, rank, 2]))) continue
          const price = await story('johtoathlonprize', [national, rank, 1])
          offers.push({ rank, item, price, name: (await host.name?.('item', item)) ?? '...' })
        }
        if (!offers.length) {
          await c.show(tr('Il n’y a plus de prix aujourd’hui.', 'There are no prizes left today.'))
          return true
        }
        const points = await story('johtoathlonpoints', [0, 0])
        await c.show(tr(`Tu as ${points} points.\nQuel prix veux-tu ?`, `You have ${points} points.\nWhich prize would you like?`))
        const labels = [...offers.map((o) => `${o.name} : ${o.price}`), tr('Retour', 'Back')]
        const pick = (await host.ds?.('athlonpick', labels)) ?? -1
        const offer = offers[pick]
        if (!offer) return true
        const bought = await story('johtoathlonbuy', [national, offer.rank])
        if (bought === 1) await story('additem', [offer.item, 1])
        await c.show(bought === 1 ? tr(`Tu reçois : ${offer.name} !`, `You got: ${offer.name}!`) : tr('Tu n’as pas assez de points.', 'You don’t have enough points.'))
      }
    }
  }
  return null
}

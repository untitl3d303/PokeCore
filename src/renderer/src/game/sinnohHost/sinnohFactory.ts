// Usine de Combat côté fenêtre : le comptoir, puis la série (location, combats, échanges). Les règles, les textes
// et le résultat viennent du jeu (main/sinnohFactoryDesk) ; ici, on enchaîne.
import type { FactoryFight, FactoryOpen, FactoryState } from '@shared/sinnohFactory'
import { dsFill, type DsTowerAsk, type DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

// chargé à la demande : la fenêtre dessinée touche au clavier, la Tour et les tests n'en ont pas besoin
const factoryScreen = async (d: HostDeps, ask: Ask, open: FactoryOpen, state: FactoryState): Promise<number[] | null> =>
  (await import('./sinnohFactoryScreen')).factoryScreen(d, ask, open, state)

async function series(d: HostDeps, ask: Ask, open: FactoryOpen): Promise<void> {
  const { counter, scene } = open
  let done = false
  try {
    for (;;) {
      let state = await ask<FactoryState | null>({ op: 'factorystate' })
      if (!state) return
      if (state.choose) {
        await d.message(state.hint)
        await d.message(scene[0])
        const picks = await factoryScreen(d, ask, open, state)
        if (!picks) return // écran quitté : la même proposition attend au comptoir
        if (!(await ask({ op: 'factorychoose', picks }))) return
        await d.message(scene[2])
      } else {
        if (state.swap) {
          await d.message(state.hint)
          let give = -1
          let take = -1
          if (await d.ask!(scene[5])) {
            const picked = await factoryScreen(d, ask, open, state)
            if (picked) [give, take] = picked
          }
          if (!(await ask({ op: 'factoryswap', give, take }))) return
        }
        state = await ask<FactoryState | null>({ op: 'factorystate' })
        if (!state) return
        if (state.brain !== null) await d.message(scene[35])
        for (let go = state.inSeries === 1; !go; ) {
          await d.message(dsFill(scene[4], state.inSeries))
          const choice = await d.choose([scene[31], scene[33], scene[34]], true)
          if (choice === 0) go = true
          else if (choice === 1 && (await d.ask!(scene[11]))) {
            await ask({ op: 'rest' })
            done = true
            await d.message(counter[10])
            return
          } else if (choice === 2 && (await d.ask!(scene[12]))) {
            await ask({ op: 'abandon' })
            done = true
            await d.message(scene[18])
            return
          }
        }
      }
      const next = await ask<FactoryFight | null>({ op: 'factoryfight' })
      if (!next) return
      await d.message(next.intro)
      await d.fight(next.id, next.lose)
      const end = await ask<DsTowerResultView | null>({ op: 'result' })
      if (!end) return // le combat n'a pas eu de fin : la série se reprend au comptoir
      if (!end.won) {
        done = true
        await d.message(next.win)
        await d.message(scene[18])
        return
      }
      if (end.brain !== null) await d.message(scene[end.brain ? 39 : 38])
      if (end.over) {
        done = true
        await d.message(scene[16])
        await d.message(dsFill(scene[17], open.player, end.points))
        await d.message(scene[18])
        return
      }
      await d.message(scene[3])
    }
  } finally {
    if (!done) await ask({ op: 'rest' }).catch(() => undefined)
  }
}

/** L'hôtesse de l'Usine ; `multi` : celle du combat à deux joueurs. */
export async function factoryCounter(d: HostDeps, ask: Ask, multi: boolean): Promise<number> {
  const open = await ask<FactoryOpen | null>({ op: 'factoryopen' })
  if (!open) return 0
  const { counter } = open
  if (open.running === 'here') {
    await d.message(counter[11])
    await ask({ op: 'resume' })
    await d.message(counter[9])
    await series(d, ask, open)
    return 1
  }
  await d.message(counter[multi ? 3 : 0])
  if (open.running === 'other') {
    await d.message(tr('Un défi vous attend déjà dans un autre bâtiment.', 'A challenge is already waiting in another building.'))
    return 0
  }
  const bye = async (): Promise<number> => (await d.message(counter[6]), 0)
  let mode: number
  for (;;) {
    await d.message(counter[multi ? 4 : 1])
    mode = await d.choose(multi ? [counter[18], counter[19], counter[20]] : [counter[16], counter[17], counter[19], counter[20]], true)
    if (mode !== (multi ? 1 : 2)) break
    await d.message(counter[multi ? 5 : 2])
  }
  if (multi || (mode !== 0 && mode !== 1)) return bye() // le Multi demande un ami : sortie polie
  await d.message(counter[7])
  const level = await d.choose([counter[21], counter[22], counter[23]], true)
  if (level !== 0 && level !== 1) return bye()
  if (!(await ask({ op: 'factoryenter', mode: mode ? 'double' : 'single', open: level === 1 }))) return bye()
  await d.message(counter[9])
  await series(d, ask, open)
  return 1
}

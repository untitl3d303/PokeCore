// Hall de Combat côté fenêtre : le comptoir, puis la série de dix. Les règles, les textes et le résultat viennent du
// jeu (main/sinnohHallDesk) ; ici, on enchaîne. Sans la grille des types de la ROM : liste du jeu.
import type { HallFight, HallOpen, HallState } from '@shared/sinnohHall'
import { HALL_MATRON, HALL_RANKS } from '@shared/sinnohHall'
import { dsFill, type DsTowerAsk, type DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

/** Choix du type ; faux = le joueur veut le menu (repos, abandon). */
async function chooseType(d: HostDeps, ask: Ask, open: HallOpen, state: HallState): Promise<boolean> {
  const { scene } = open
  const view = open.art ? d.scene?.() : null
  if (state.brain !== null) {
    await d.message(scene[32])
    if (view && (await (await import('./sinnohHallGrid')).hallGrid(view, open.art!, state)) < 0) return false
    return !!(await ask({ op: 'hallpick', type: HALL_MATRON }))
  }
  await d.message(scene[23])
  for (;;) {
    if (view) {
      const type = await (await import('./sinnohHallGrid')).hallGrid(view, open.art!, state)
      const got = state.types.find((t) => t.type === type)
      if (!got) return false
      if (await d.ask!(dsFill(scene[24], got.name, got.rank + 1))) return !!(await ask({ op: 'hallpick', type }))
      continue
    }
    const list = state.types.filter((t) => t.rank < HALL_RANKS)
    const i = await d.choose(list.map((t) => `${t.name}  ${t.rank + 1}`), true)
    if (i < 0) return false
    if (await d.ask!(dsFill(scene[24], list[i].name, list[i].rank + 1))) return !!(await ask({ op: 'hallpick', type: list[i].type }))
  }
}

async function series(d: HostDeps, ask: Ask, open: HallOpen): Promise<void> {
  const { counter, scene } = open
  let done = false
  let first = true
  try {
    for (;;) {
      const state = await ask<HallState | null>({ op: 'hallstate' })
      if (!state) return
      // entre deux combats : continuer, se reposer, abandonner
      let menu = !first
      first = false
      for (;;) {
        if (menu) {
          await d.message(dsFill(scene[3], state.inSeries))
          const choice = await d.choose([scene[19], scene[21], scene[22]], true)
          if (choice === 1 && (await d.ask!(scene[9]))) {
            await ask({ op: 'rest' })
            done = true
            await d.message(counter[6])
            return
          }
          if (choice === 2 && (await d.ask!(scene[10]))) {
            await ask({ op: 'abandon' })
            done = true
            await d.message(counter[6])
            return
          }
          if (choice !== 0) continue
        }
        if (state.chosen || (await chooseType(d, ask, open, state))) break
        menu = true
      }
      const next = await ask<HallFight | null>({ op: 'hallfight' })
      if (!next) return
      await d.message(next.intro)
      await d.fight(next.id, next.lose)
      const end = await ask<DsTowerResultView | null>({ op: 'result' })
      if (!end) return // le combat n'a pas eu de fin : la série se reprend au comptoir
      if (!end.won) {
        done = true
        await d.message(next.win)
        await d.message(counter[6])
        return
      }
      if (end.brain !== null) await d.message(scene[end.brain ? 36 : 34])
      if (end.over) {
        done = true
        await d.message(dsFill(scene[14], state.name))
        await d.message(dsFill(scene[15], open.player, end.points))
        await d.message(counter[6])
        return
      }
      await d.message(dsFill(scene[2], state.name))
    }
  } finally {
    if (!done) await ask({ op: 'rest' }).catch(() => undefined)
  }
}

/** L'hôtesse du Hall ; `multi` : celle du combat à deux joueurs. */
export async function hallCounter(d: HostDeps, ask: Ask, multi: boolean): Promise<number> {
  const open = await ask<HallOpen | null>({ op: 'hallopen' })
  if (!open) return 0
  const { counter } = open
  if (open.running === 'here') {
    await d.message(counter[11])
    await ask({ op: 'resume' })
    await series(d, ask, open)
    return 1
  }
  await d.message(counter[multi ? 3 : 0])
  const bye = async (): Promise<number> => (await d.message(counter[6]), 0)
  if (open.running === 'other') {
    await d.message(tr('Un défi vous attend déjà dans un autre bâtiment.', 'A challenge is already waiting in another building.'))
    return 0
  }
  if (multi) return bye() // le Multi demande un ami : sortie polie
  for (;;) {
    await d.message(counter[1])
    const choice = await d.choose([counter[16], counter[17], counter[19], counter[20]], true)
    if (choice === 0) break
    if (choice === 2) await d.message(counter[2])
    else if (choice === 1) await d.message(tr('Le combat Duo du Hall n’est pas encore ouvert.', 'The Hall’s Double Battle is not open yet.'))
    else return bye()
  }
  const excluded = await ask<number[]>({ op: 'halleligible' })
  const slot = await d.pickParty!(excluded, tr('Choisis un monstre de N.30 au moins.', 'Pick one of at least Lv. 30.'))
  if (slot < 0) return bye()
  const streak = await ask<{ old: string | null; name: string } | null>({ op: 'hallstreak', slot })
  if (!streak) return bye()
  if (streak.old !== null && !(await d.ask!(dsFill(counter[34], streak.old, streak.name)))) return bye()
  if (!(await ask({ op: 'hallenter', slot }))) {
    await d.message(counter[35])
    return 0
  }
  await d.message(counter[9])
  await series(d, ask, open)
  return 1
}

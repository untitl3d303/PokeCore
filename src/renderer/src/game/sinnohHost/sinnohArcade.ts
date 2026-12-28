// Arcade de Combat côté fenêtre : le comptoir, puis la série de sept avec sa roulette. Les règles, les textes et le
// résultat viennent du jeu (main/sinnohArcadeDesk) ; ici, on enchaîne.
import type { ArcadeFight, ArcadeNotice, ArcadeOpen, ArcadeState } from '@shared/sinnohArcade'
import { dsFill, type DsTowerAsk, type DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

// chargé à la demande : la fenêtre dessinée touche au clavier
async function roulette(d: HostDeps, ask: Ask, state: ArcadeState): Promise<number | null> {
  if (!d.scene?.()) return null
  try {
    return await (await import('./sinnohArcadeScreen')).arcadeScreen(d, ask, state)
  } catch (e) {
    console.error(e)
    return null // le jeu tire la case
  }
}

/** Entre deux combats : vrai = continuer, faux = repos ou abandon (la série est rangée). */
async function carryOn(d: HostDeps, ask: Ask, open: ArcadeOpen, inSeries: number): Promise<boolean> {
  const { counter, scene } = open
  for (;;) {
    await d.message(dsFill(scene[4], inSeries))
    const choice = await d.choose([scene[72], scene[74], scene[75]], true)
    if (choice === 0) return true
    if (choice === 1 && (await d.ask!(scene[10]))) {
      await ask({ op: 'rest' })
      await d.message(counter[28])
      return false
    }
    if (choice === 2 && (await d.ask!(scene[13]))) {
      await ask({ op: 'abandon' })
      await d.message(scene[69])
      await d.message(counter[6])
      return false
    }
  }
}

/** Fin d'un combat (gagné ou évité) ; vrai = la série est finie. */
async function after(d: HostDeps, open: ArcadeOpen, end: DsTowerResultView, lost?: string): Promise<boolean> {
  const { counter, scene } = open
  if (!end.won) {
    if (lost) await d.message(lost)
    await d.message(scene[69])
    await d.message(counter[6])
    return true
  }
  if (end.brain !== null) await d.message(scene[end.brain ? 80 : 79])
  if (!end.over) {
    await d.message(scene[3])
    return false
  }
  await d.message(scene[66])
  await d.message(dsFill(scene[67], open.player, end.points))
  await d.message(scene[69])
  await d.message(counter[6])
  return true
}

async function series(d: HostDeps, ask: Ask, open: ArcadeOpen): Promise<void> {
  const { scene } = open
  let done = false
  let first = true
  try {
    for (;;) {
      let state = await ask<ArcadeState | null>({ op: 'arcadestate' })
      if (!state) return
      if (first) {
        await d.message(scene[19])
        if (state.inSeries === 1) await d.message(scene[0])
      } else if (!(await carryOn(d, ask, open, state.inSeries))) {
        done = true
        return
      }
      first = false
      if (state.effect === null) {
        if (state.brain !== null) await d.message(scene[76])
        await d.message(dsFill(scene[20], state.inSeries))
        await d.message(scene[21])
        await ask({ op: 'arcadestop', cell: await roulette(d, ask, state) })
      }
      const notice = await ask<ArcadeNotice | null>({ op: 'arcadenotice' })
      if (!notice) return
      for (const line of notice.lines) await d.message(line)
      if (notice.skip) {
        const end = await ask<DsTowerResultView | null>({ op: 'arcadeskip' })
        if (!end) return
        if (await after(d, open, end)) {
          done = true
          return
        }
        continue
      }
      const next = await ask<ArcadeFight | null>({ op: 'arcadefight' })
      if (!next) return
      await d.message(scene[55])
      await d.message(next.intro)
      await d.fight(next.id, next.lose)
      const end = await ask<DsTowerResultView | null>({ op: 'result' })
      if (!end) return // le combat n'a pas eu de fin : la série se reprend au comptoir
      if (await after(d, open, end, next.win)) {
        done = true
        return
      }
    }
  } finally {
    if (!done) await ask({ op: 'rest' }).catch(() => undefined)
  }
}

/** L'hôtesse de l'Arcade ; `multi` : celle du combat à deux joueurs. */
export async function arcadeCounter(d: HostDeps, ask: Ask, multi: boolean): Promise<number> {
  const open = await ask<ArcadeOpen | null>({ op: 'arcadeopen' })
  if (!open) return 0
  const { counter } = open
  if (open.running === 'here') {
    await d.message(counter[33])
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
  let double = false
  for (;;) {
    await d.message(counter[1])
    const choice = await d.choose([counter[38], counter[39], counter[41], counter[42]], true)
    if (choice === 0) break
    if (choice === 2) await d.message(counter[2])
    else if (choice === 1) {
      double = true
      break
    }
    else return bye()
  }
  await d.message(counter[7])
  const excluded = await ask<number[]>({ op: 'arcadeexcluded' })
  const slots: number[] = []
  while (slots.length < 3) {
    const slot = await d.pickParty!([...excluded, ...slots], tr(`Choisis le monstre ${slots.length + 1} sur 3.`, `Pick ${slots.length + 1} of 3.`))
    if (slot < 0) return bye()
    slots.push(slot)
  }
  if (!(await ask({ op: 'arcadeenter', slots, double }))) {
    await d.message(counter[8].replace(/\{DS\d+\}/g, '3'))
    return 0
  }
  await d.message(counter[32])
  await series(d, ask, open)
  return 1
}

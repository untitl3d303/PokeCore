// Castel de Combat côté fenêtre : le comptoir, puis la série de sept avec son menu entre deux combats. Les règles, les
// prix et le résultat viennent du jeu (main/sinnohCastleDesk) ; ici, on enchaîne.
import { CASTLE_PASS, type CastleFight, type CastleOpen, type CastleState } from '@shared/sinnohCastle'
import { dsFill, type DsTowerResultView } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import { foeScreen, ownScreen, type Ask } from './sinnohCastleShop'
import type { HostDeps } from './types'

/** Entre deux combats : vrai = continuer, faux = repos ou abandon (la série est rangée). */
async function carryOn(d: HostDeps, ask: Ask, open: CastleOpen): Promise<boolean> {
  const { counter, scene } = open
  for (;;) {
    const choice = await d.choose([scene[45], scene[47], scene[48]], true)
    if (choice === 0) return true
    if (choice === 1 && (await d.ask!(scene[11]))) {
      await ask({ op: 'rest' })
      await d.message(counter[28])
      return false
    }
    if (choice === 2 && (await d.ask!(scene[14]))) {
      await ask({ op: 'abandon' })
      await d.message(scene[42])
      await d.message(counter[6])
      return false
    }
  }
}

/** Fin d'un combat (gagné ou passé) ; vrai = la série est finie. */
async function after(d: HostDeps, ask: Ask, open: CastleOpen, end: DsTowerResultView, passed: boolean): Promise<boolean> {
  const { counter, scene } = open
  const bye = async (): Promise<boolean> => {
    await d.message(scene[42])
    await d.message(counter[6])
    return true
  }
  if (!end.won) return bye()
  if (end.brain !== null) await d.message(scene[end.brain ? 57 : 55])
  if (!passed) {
    const cp = await ask<number>({ op: 'castleearned' })
    await d.message(dsFill(scene[cp >= 40 ? 31 : cp >= 25 ? 32 : cp >= 15 ? 33 : 34], '', open.player))
    await d.message(dsFill(scene[39], cp))
  }
  if (!end.over) {
    await d.message(scene[4])
    return false
  }
  await d.message(dsFill(scene[40], open.player))
  await d.message(dsFill(scene[41], open.player, end.points))
  return bye()
}

async function series(d: HostDeps, ask: Ask, open: CastleOpen): Promise<void> {
  const { scene } = open
  let done = false
  let first = true
  try {
    for (;;) {
      const state = await ask<CastleState | null>({ op: 'castlestate' })
      if (!state) return
      if (first) await d.message(state.inSeries === 1 ? dsFill(scene[1], open.player) : scene[3])
      else if (!(await carryOn(d, ask, open))) {
        done = true
        return
      }
      first = false
      let passed: DsTowerResultView | null = null
      for (;;) {
        await d.message(scene[20])
        const choice = await d.choose([scene[49], scene[50], scene[51], ...(state.canPass ? [scene[52]] : [])], false)
        if (choice === 0) await ownScreen(d, ask, open)
        else if (choice === 1) await foeScreen(d, ask, open)
        else if (choice === 2) break
        else if (choice === 3 && state.canPass) {
          if (!(await d.ask!(dsFill(scene[25], CASTLE_PASS)))) continue
          passed = await ask<DsTowerResultView | null>({ op: 'castlepass' })
          if (passed) break
          await d.message(scene[28])
        } else return // menu fermé sans choix (scène coupée) : la série est mise au repos
      }
      if (passed) {
        await d.message(scene[44])
        if (await after(d, ask, open, passed, true)) {
          done = true
          return
        }
        continue
      }
      const next = await ask<CastleFight | null>({ op: 'castlefight' })
      if (!next) return
      await d.message(dsFill(scene[5], state.inSeries))
      await d.message(next.intro)
      await d.fight(next.id, next.lose)
      const end = await ask<DsTowerResultView | null>({ op: 'result' })
      if (!end) return // le combat n'a pas eu de fin : la série se reprend au comptoir
      if (await after(d, ask, open, end, false)) {
        done = true
        return
      }
    }
  } finally {
    if (!done) await ask({ op: 'rest' }).catch(() => undefined)
  }
}

/** L'hôtesse du Castel ; `multi` : celle du combat à deux joueurs. */
export async function castleCounter(d: HostDeps, ask: Ask, multi: boolean): Promise<number> {
  const open = await ask<CastleOpen | null>({ op: 'castleopen' })
  if (!open) return 0
  const { counter } = open
  const bye = async (): Promise<number> => (await d.message(counter[6]), 0)
  if (open.running === 'here') {
    await d.message(counter[33])
    await ask({ op: 'resume' })
    await series(d, ask, open)
    return 1
  }
  await d.message(counter[multi ? 3 : 0])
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
  const excluded = await ask<number[]>({ op: 'castleexcluded' })
  const slots: number[] = []
  while (slots.length < 3) {
    const slot = await d.pickParty!([...excluded, ...slots], tr(`Choisis le monstre ${slots.length + 1} sur 3.`, `Pick ${slots.length + 1} of 3.`))
    if (slot < 0) return bye()
    slots.push(slot)
  }
  if (!(await ask({ op: 'castleenter', slots, double }))) {
    await d.message(counter[8].replace(/\{DS\d+\}/g, '3'))
    return 0
  }
  await d.message(counter[32])
  await series(d, ask, open)
  return 1
}

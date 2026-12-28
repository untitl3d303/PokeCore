// Les deux « écrans » du Castel : sa propre équipe (soins, objets, fiches) et l'équipe adverse (identité, niveau, fiches,
// passer). Menus sur la boîte du jeu, avec les phrases de la ROM.
import type { CastleBought, CastleBuy, CastleOpen, CastleState } from '@shared/sinnohCastle'
import { CASTLE_COST } from '@shared/sinnohCastle'
import { dsFill, type DsTowerAsk } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import type { HostDeps } from './types'

export type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

const PAGE = 6

/** Choix dans une liste, par pages ; -1 : retour. */
export async function pick(d: HostDeps, options: string[], back: string): Promise<number> {
  for (let page = 0; ; ) {
    const shown = options.slice(page, page + PAGE)
    const more = options.length > PAGE ? [tr('SUITE', 'MORE')] : []
    const c = await d.choose([...shown, ...more, back], true)
    if (c >= 0 && c < shown.length) return page + c
    if (more.length && c === shown.length) page = page + PAGE < options.length ? page + PAGE : 0
    else return -1
  }
}

const state = (ask: Ask): Promise<CastleState | null> => ask<CastleState | null>({ op: 'castlestate' })
const buy = (ask: Ask, what: CastleBuy): Promise<CastleBought> => ask<CastleBought>({ op: 'castlebuy', buy: what })
/** Les quatre valeurs d'une fiche, avec les intitulés de la banque (mêmes rangs à partir de `at`). */
const sheetText = (t: string[], at: number, s: { item: string; nature: string; ability: string; stats: number[] }): string[] => [
  `${t[at]} : ${s.item || '--'}\n${t[at + 2]} : ${s.nature}`,
  `${t[at + 4]} : ${s.ability}`,
  `${t[at + 6]} ${s.stats[0]}   ${t[at + 8]} ${s.stats[1]}\n${t[at + 10]} ${s.stats[2]}   ${t[at + 12]} ${s.stats[3]}`,
  `${t[at + 14]} ${s.stats[4]}`
]
const movesText = (moves: { name: string; pp: number; max: number }[]): string[] =>
  [0, 2].flatMap((i) => (moves[i] ? [moves.slice(i, i + 2).map((m) => `${m.name}  ${m.pp}/${m.max}`).join('\n')] : []))

async function heal(d: HostDeps, ask: Ask, open: CastleOpen, slot: number): Promise<void> {
  const t = open.self
  for (;;) {
    const s = await state(ask)
    if (!s) return
    const c = await pick(d, [t[19], t[20], t[21], t[22]], t[23])
    if (c < 0) return
    if (c === 3) {
      await rankUp(d, ask, open, 0)
      continue
    }
    if (s.ranks[0] < c + 1) await d.message(t[33])
    else if (await d.ask!(dsFill(t[55], s.heal[c]))) {
      const got = await buy(ask, { what: 'heal', kind: c, slot })
      if (got.ok) await d.message(dsFill(t[34 + c], s.mine[slot].name))
      else await d.message(t[got.why === 'cp' ? 32 : got.why === 'rank' ? 33 : 37])
    }
  }
}

/** Montée d'un rang de sa propre équipe : 0 soins, 1 objets. */
async function rankUp(d: HostDeps, ask: Ask, open: CastleOpen, rank: 0 | 1): Promise<void> {
  const t = open.self
  const s = await state(ask)
  if (!s) return
  if (!s.rankCosts[rank]) return d.message(t[rank ? 52 : 27])
  if (!(await d.ask!(dsFill(t[38], s.rankCosts[rank])))) return
  const got = await buy(ask, { what: 'rank', rank })
  const line = rank ? 68 : 42
  await d.message(got.ok ? dsFill(t[line + (s.ranks[rank] - 1)], '', '', '', '', '', open.player) : t[41])
}

async function rent(d: HostDeps, ask: Ask, open: CastleOpen, slot: number): Promise<void> {
  const t = open.self
  for (;;) {
    const s = await state(ask)
    if (!s) return
    const c = await pick(d, [t[44], t[45], t[46]], t[47])
    if (c < 0) return
    if (c === 2) {
      await rankUp(d, ask, open, 1)
      continue
    }
    const berry = c === 0
    const list = berry ? s.berries : s.items
    if (!list.length) {
      await d.message(t[54])
      continue
    }
    const index = await pick(d, list.map((o) => `${o.name}  ${dsFill(t[2], o.price)}`), t[47])
    if (index < 0 || !(await d.ask!(dsFill(t[55], list[index].price)))) continue
    let got = await buy(ask, { what: 'rent', berry, index, slot, swap: false })
    if (!got.ok && got.why === 'held') {
      await d.message(dsFill(t[60], s.mine[slot].name, s.mine[slot].item))
      if (!(await d.ask!(t[61]))) continue
      got = await buy(ask, { what: 'rent', berry, index, slot, swap: true })
    }
    await d.message(got.ok ? dsFill(t[59], s.mine[slot].name, list[index].name) : t[32])
  }
}

/** Écran « propre équipe ». */
export async function ownScreen(d: HostDeps, ask: Ask, open: CastleOpen): Promise<void> {
  const t = open.self
  for (;;) {
    const s = await state(ask)
    if (!s) return
    await d.message(dsFill(t[2], s.cp))
    const slot = await pick(d, s.mine.map((m) => `${m.name} N.${m.level}  ${tr('PV', 'HP')} ${m.hp}/${m.maxHp}`), t[13])
    if (slot < 0) return
    for (;;) {
      const now = await state(ask)
      if (!now) return
      const c = await pick(d, [t[9], t[10], open.foe[10], open.foe[34]], t[13])
      if (c < 0) break
      if (c === 0) await heal(d, ask, open, slot)
      else if (c === 1) await rent(d, ask, open, slot)
      else for (const line of c === 2 ? sheetText(t, 70, now.mine[slot]) : movesText(now.mine[slot].moves)) await d.message(line)
    }
  }
}

/** Numéros des phrases de l'écran adverse placées après des lignes propres à chaque jeu. */
export function later(t: string[]): { moves: number; rank: number; gained: number } {
  const after = (from: number, tag: string): number => t.findIndex((s, i) => i > from && s.includes(tag) && s.length > 30)
  const moves = after(65, '{DS0}')
  const rank = after(moves + 3, '{DS0}')
  return { moves, rank, gained: t.findIndex((s, i) => i > rank && s.includes('{DS5}')) }
}

async function level(d: HostDeps, ask: Ask, t: string[], slot: number): Promise<void> {
  await d.message(t[21])
  const c = await pick(d, [t[22], t[23]], t[24])
  if (c < 0) return
  const step = c === 0 ? 1 : -1
  const s = await state(ask)
  if (!s) return
  if (s.foes[slot].adj === step) return d.message(t[step > 0 ? 29 : 30])
  if (!(await d.ask!(dsFill(t[25], step > 0 ? CASTLE_COST.up : CASTLE_COST.down)))) return
  const got = await buy(ask, { what: 'level', slot, step })
  await d.message(got.ok ? t[step > 0 ? 31 : 32] : t[got.why === 'cp' ? 28 : step > 0 ? 29 : 30])
}

async function summary(d: HostDeps, ask: Ask, open: CastleOpen, slot: number): Promise<void> {
  const t = open.foe
  const lines = later(t)
  for (;;) {
    const s = await state(ask)
    if (!s) return
    const c = await pick(d, [t[33], t[34], t[35]], t[36])
    if (c < 0) return
    const foe = s.foes[slot]
    if (c === 0) {
      if (!foe.sheet) {
        if (!(await d.ask!(dsFill(t[43], CASTLE_COST.stats)))) continue
        const got = await buy(ask, { what: 'stats', slot })
        if (!got.ok) {
          await d.message(t[46])
          continue
        }
      }
      const sheet = (await state(ask))?.foes[slot].sheet
      if (sheet) for (const line of sheetText(t, 48, sheet)) await d.message(line)
    } else if (c === 1) {
      if (s.ranks[2] < 2) {
        await d.message(t[39])
        continue
      }
      if (!foe.moves) {
        if (!(await d.ask!(dsFill(t[lines.moves], CASTLE_COST.moves)))) continue
        const got = await buy(ask, { what: 'moves', slot })
        if (!got.ok) {
          await d.message(t[46])
          continue
        }
      }
      const moves = (await state(ask))?.foes[slot].moves
      if (moves) for (const line of movesText(moves)) await d.message(line)
    } else if (!s.rankCosts[2]) await d.message(t[40])
    else if (await d.ask!(dsFill(t[lines.rank], s.rankCosts[2]))) {
      const got = await buy(ask, { what: 'rank', rank: 2 })
      await d.message(got.ok ? dsFill(t[lines.gained], '', '', '', '', '', open.player) : t[46])
    }
  }
}

/** Écran « équipe adverse ». */
export async function foeScreen(d: HostDeps, ask: Ask, open: CastleOpen): Promise<void> {
  const t = open.foe
  for (;;) {
    const s = await state(ask)
    if (!s) return
    await d.message(dsFill(t[2], s.cp))
    await d.message(t[4])
    const slot = await pick(d, s.foes.map((f) => `${f.name ?? '???'} N.${f.level}`), t[11])
    if (slot < 0) return
    for (;;) {
      const c = await pick(d, [t[8], t[9], t[10]], t[11])
      if (c < 0) break
      if (c === 1) await level(d, ask, t, slot)
      else if (c === 2) await summary(d, ask, open, slot)
      else {
        let name = (await state(ask))?.foes[slot].name
        if (!name) {
          if (!(await d.ask!(dsFill(t[16], CASTLE_COST.identity)))) continue
          if (!(await buy(ask, { what: 'identity', slot })).ok) {
            await d.message(t[28])
            continue
          }
          name = (await state(ask))?.foes[slot].name
        }
        await d.message(dsFill(t[20], name ?? '???'))
      }
    }
  }
}

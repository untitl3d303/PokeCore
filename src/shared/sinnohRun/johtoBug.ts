// Concours d'insectes : instructions « jobug... » (écrites par nds/hgss/ops/bug).
import { BUG_PLAYER } from '../johtoBug'
import type { SinnohOp } from './types'

export const johtoBugOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('jobug')) return null
  const { vars, host, flags, state } = c
  const story = async (name: string, args: number[] = []): Promise<number> => (await host.story?.(name, args)) ?? 0
  const species = async (n: number): Promise<string> => (await host.name?.('species', n)) ?? '...'
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  switch (op) {
    case 'jobugstart': await story('johtobugstart', [value(a[0])]); return true
    case 'jobugend': await story('johtobugend'); return true
    case 'jobugclean': await story('johtobugclean'); return true
    case 'jobugdaily': if (!(await story('johtobugdone'))) flags.delete(a[0]); return true
    case 'jobuglead': vars[a[0]] = await story('johtobuglead'); return true
    case 'jobugtime': state.buffers[a[0]] = String(await story('johtobugleft')); return true
    case 'jobugrival': vars[a[1]] = await story('johtobugrival', [value(a[0])]); return true
    case 'jobugjudge':
      vars[a[0]] = await story('johtobugjudge')
      vars[a[1]] = await story('johtobugprize')
      vars[a[2]] = await story('johtobugkept')
      return true
    case 'jobugwinner': { // a = [place, noms des participants, noms des classes, nom du joueur]
      const [place, names, classes, player] = a
      c.decision() // la même annonce revient avant chaque place : ce n'est pas une boucle
      const get = (field: number): Promise<number> => story('johtobugwinner', [place, field])
      const id = await get(0)
      state.buffers[0] = c.textAt(id === BUG_PLAYER ? player : names + id)
      state.buffers[1] = await species(await get(1))
      if (id !== BUG_PLAYER) state.buffers[2] = c.textAt(classes + (await get(2)))
      state.buffers[3] = String(await get(3))
      return true
    }
    case 'jobugnick': { // surnom de l'insecte gardé, avant de rendre l'équipe
      const slot = await story('johtobugtake')
      if (slot >= 0) await host.ds?.('nickname', slot)
      return true
    }
    case 'jobugmonnick': { // nom de l'insecte ; 1 = l'équipe était pleine, il part au PC
      const kept = await story('johtobugkept')
      vars[a[1]] = kept ? await story('johtobugfull') : 0
      if (kept) state.buffers[a[0]] = (await story('johtobugtaken')) ? (await host.name?.('partymon', 1)) ?? (await species(kept)) : await species(kept)
      return true
    }
  }
  return null
}

// Scripts : Poffins (vérifier, cuisiner, donner, compter les places). Les règles sont côté jeu (main/sinnohPoffins).
import type { SinnohOp } from './types'

export const poffinsOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dspoffin')) return null
  const { vars, host } = c
  const story = async (name: string, args: number[] = []): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'dspoffincheck': vars[a[0]] = await story('poffincheck'); return true
    case 'dspoffinroom': vars[a[0]] = await story('poffinroom'); return true
    case 'dspoffinfree': vars[a[0]] = await story('poffinfree'); return true
    case 'dspoffingive': { // a : variable de sortie, puis six paires (valeur, variable ?)
      const val = (i: number): number => (a[2 + 2 * i] ? vars[a[1 + 2 * i]] ?? 0 : a[1 + 2 * i])
      vars[a[0]] = await story('poffingive', [0, 1, 2, 3, 4, 5].map(val))
      return true
    }
    case 'dspoffincook':
      c.decision()
      await host.ds?.('poffincook', a[0])
      return true
  }
  return null
}

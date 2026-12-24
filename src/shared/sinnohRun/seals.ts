// Scripts : sceaux (compter, donner, nommer l'étal, ouvrir l'éditeur). Les règles sont côté jeu (main/sinnohSeals).
import type { SinnohOp } from './types'

export const sealsOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsseal')) return null
  const { vars, host, state } = c
  const val = (i: number): number => (a[i + 1] ? vars[a[i]] ?? 0 : a[i])
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'dssealcount': vars[a[2]] = await story('sealcount', [val(0)]); return true
    case 'dssealgive': { // [sceau, variable ?, quantité, variable ?] ; la quantité est signée
      const qty = val(2)
      await story('sealgive', [val(0), qty > 0x7fff ? qty - 0x10000 : qty])
      return true
    }
    case 'dssealunique': vars[a[0]] = await story('sealunique', []); return true
    case 'dssealname': { // [emplacement, banque des noms, sceau, variable ?]
      state.buffers[a[0]] = c.textAt(a[1] + (await story('sealnameindex', [val(2)]))).replace(/\n+/g, ' ')
      return true
    }
    case 'dssealrandom': { // trois sceaux différents
      const got: number[] = []
      for (const dest of a) {
        const n = await story('sealrandom', got)
        got.push(n)
        vars[dest] = n
      }
      return true
    }
    case 'dssealmart': // [étal, variable ?]
      c.decision()
      await host.ds?.('sealmart', val(0))
      return true
    case 'dssealedit':
      c.decision()
      await host.ds?.('sealedit')
      return true
  }
  return null
}

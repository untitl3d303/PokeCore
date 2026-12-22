// Attaques de terrain, vélo, mécanismes des arènes et des cartes : instructions « ds » jouées par runScript.
import type { SinnohOp } from './types'

export const fieldOp: SinnohOp = async (op, a, c) => {
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const host = async (name: string, ...args: unknown[]): Promise<number> => (await c.host.ds?.(name, ...args)) ?? 0
  switch (op) {
    case 'dsflagget': c.vars[a[1]] = c.flags.has(a[0]) ? 1 : 0; return true
    case 'dsuse': c.decision(); await host('fieldUse', a[0]); return true
    case 'dsgym': await host('gym', a[0], a[1] ?? 0); return true
    case 'dsflash': await host('flash'); return true
    case 'dsflashget': c.vars[a[0]] = await host('flashOn'); return true
    case 'dsdefog': await host('defog'); return true
    case 'dsfieldmove': await host('fieldMove', value(a[0])); return true
    case 'dsonbike': c.vars[a[0]] = await host('onBike'); return true
    case 'dssetbike': await host('setBike', a[0]); return true
  }
  return null
}

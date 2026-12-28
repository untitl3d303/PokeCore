// Scènes du Monde Distorsion et des Colonnes Lances : instructions « ds » jouées par runScript.
import type { SinnohOp } from './types'

export const dwScenesOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsdw') || op === 'dsdw') return null // « dsdw » : les dalles (scenes.ts)
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  switch (op) {
    case 'dsdwhold': await c.host.ds?.('dwhold', value(a[0])); return true
    case 'dsdwshadow': await c.host.ds?.('dwshadow', a[0], a[1]); return true
    case 'dsdwshadowend': await c.host.ds?.('dwshadowend'); return true
    case 'dsdwlift': await c.host.ds?.('dwlift', a[0], a[1], a[2], a[3]); return true
    case 'dsdwspear': { // cinématique des Colonnes Lances : les phrases sont lues d'avance
      c.decision()
      // {DS0} : le nom du joueur, dans le rêve d'Hélio
      await c.host.ds?.('dwspear', ...a.map((p) => c.textAt(p).replace('{DS0}', '{PLAYER}')))
      return true
    }
    case 'dsdwfx': await c.host.ds?.('dwfx', a[0], a[1], a[2]); return true
    case 'dsdwfxwait': await c.host.ds?.('dwfxwait'); return true
    case 'dsdwgira': await c.host.story?.('sinnohgiratina', [value(a[0])]); return true
    default: return null
  }
}

// Secousses, ascenseurs, piste cyclable et petits effets de scène : instructions « ds » jouées par runScript.
import type { SinnohOp } from './types'

export const shakesOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsx_')) return null
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const host = async (name: string, ...args: unknown[]): Promise<number> => (await c.host.ds?.(name, ...args)) ?? 0
  switch (op) {
    case 'dsx_road': await host('cycleRoad', a[0], c.textAt(a[1])); return true
    case 'dsx_quake': {
      if (value(a[0]) === 0) { await host('quake', 0); return true }
      // grand choc : la musique se tait, un temps, la secousse qui s'éteint, un temps, la musique revient
      await c.host.musicFade?.(0, 1, false)
      await c.host.delay?.(32)
      await host('quake', 1)
      await c.host.delay?.(32)
      await c.host.musicFade?.(127, 16, true)
      return true
    }
    case 'dsx_shake': await host('shakeObject', value(a[0]), value(a[1]), value(a[2]), value(a[3]), value(a[4])); return true
    case 'dsx_flicker': await host('flickerObject', value(a[0]), value(a[1]), value(a[2])); return true
    case 'dsx_elevator': await host('elevator', value(a[0]), value(a[1])); return true
    case 'dsx_platform': await host('platform', a[0], a[1]); return true
    case 'dsx_liftfresh': { // entré par le bas (porte du sud) : la plateforme n'a pas encore servi
      const p = c.host.playerPos?.()
      c.vars[a[0]] = !p || p.y >= 6 ? 1 : 0
      return true
    }
    case 'dsx_floor': await host('floorWindow', c.textAt(a[0]), c.textAt(a[1]).replace('{DS0}', c.state.buffers[0] ?? '')); return true
    case 'dsx_floorclose': await host('floorWindow', null); return true
    case 'dsx_shard': {
      // quatre prix, un par chiffre en base 16 (rouge, bleu, jaune, vert)
      const price = (await c.host.story?.('sinnohtutorprice', [value(a[0])])) ?? 0
      const rows = [1, 2, 3, 4].flatMap((n) => [c.textAt(a[n]), c.textAt(a[5]).replace('{DS0}', String((price >> (4 * (n - 1))) & 15).padStart(3, ' '))])
      await host('shardWindow', rows)
      return true
    }
    case 'dsx_shardclose': await host('shardWindow', null); return true
  }
  return null
}

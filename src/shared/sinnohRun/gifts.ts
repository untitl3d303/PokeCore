// Rubans, foulards, Jardin Trophée et villa : instructions « ds » jouées par runScript.
import { GIFT, TROPHY_MONS, TROPHY_VARS } from '../dsGifts'
import type { SinnohOp } from './types'

export const giftsOp: SinnohOp = async (op, a, c) => {
  const { vars, state, host } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const ask = async (code: number, ...args: number[]): Promise<number> => (await host.story?.('sinnohgift', [code, ...args])) ?? 0
  const species = async (slot: number): Promise<number> => (vars[TROPHY_VARS[slot]] ? ask(GIFT.trophy, vars[TROPHY_VARS[slot]] - 1) : 0)
  switch (op) {
    case 'dsclear': await ask(GIFT.champion); return null // le reste de la fin se joue ailleurs
    case 'dsribcount': vars[a[0]] = await ask(GIFT.ribbonCount); return true
    case 'dsribhas': vars[a[0]] = await ask(GIFT.ribbonHas, value(a[1]), value(a[2])); return true
    case 'dsribgive': await ask(GIFT.ribbonGive, value(a[0]), value(a[1])); return true
    case 'dsribname': await host.ds?.('ribbonname', state.buffers, a[0], value(a[1])); return true
    case 'dscondition': vars[a[2]] = await ask(GIFT.condition, value(a[0]), value(a[1])); return true
    case 'dsfootprint': {
      const r = await ask(GIFT.footprint, value(a[2]))
      vars[a[0]] = r >> 8
      vars[a[1]] = r & 255
      return true
    }
    case 'dsfurniture': vars[a[1]] = await ask(GIFT.furniture, value(a[0])); return true
    case 'dstrophyslot': vars[a[0]] = await species(0); return true
    case 'dstrophyadd': { // la nouvelle prend la première place, l'ancienne passe en seconde
      const taken = [await species(0), await species(1)]
      let next = -1
      for (let i = 0; i < 200 && next < 0; i++) {
        const pick = Math.floor(Math.random() * TROPHY_MONS)
        const found = await ask(GIFT.trophy, pick)
        if (!found) return true
        if (!taken.includes(found)) next = pick
      }
      if (next >= 0) {
        vars[TROPHY_VARS[1]] = vars[TROPHY_VARS[0]] ?? 0
        vars[TROPHY_VARS[0]] = next + 1
      }
      return true
    }
  }
  return null
}

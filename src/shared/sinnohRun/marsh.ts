// Grand Marais, météorites, télé de Joliberges, phare et juge de la Tour : instructions « ds » jouées par runScript.
import { SINNOH_TRAM_VAR, TRAM_AT, TRAM_NOT_AT, TRAM_RIDE, tramStop } from '../sinnohMarsh'
import type { SinnohOp } from './types'

const PHRASE_HP = 122 // rang, dans la banque de la Tour, de la phrase des PV (supposé ; vérifié sur la ROM par l'essai)

export const marshOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, ...args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const show = async (name: string, ...args: unknown[]): Promise<void> => {
    c.decision()
    await host.ds?.(name, ...args)
  }
  switch (op) {
    case 'dstram': { // [arrêt visé, mouvement]
      const from = tramStop(vars[SINNOH_TRAM_VAR])
      const to = value(a[0])
      if (to === from || to > 2) return true
      vars[SINNOH_TRAM_VAR] = to + 1
      await show('tram', from, to, a[1] === TRAM_RIDE ? 1 : 0)
      return true
    }
    case 'dstramat': vars[a[1]] = tramStop(vars[SINNOH_TRAM_VAR]) === a[0] ? TRAM_AT : TRAM_NOT_AT; return true
    case 'dsmarshlook': await show('marshlook'); return true
    case 'dslighthouse': await show('lighthouse'); return true
    case 'dslibrarytv': await show('librarytv'); return true
    case 'dsdeoxys': await story('johtodeoxys', value(a[0])); return true // même service que HeartGold
    case 'dsjudge': { // [case, total, phrase de la meilleure, sa valeur]
      const r = await story('marshjudge', value(a[0]))
      vars[a[1]] = Math.floor(r / 10000)
      vars[a[2]] = PHRASE_HP + (Math.floor(r / 100) % 100)
      vars[a[3]] = r % 100
      return true
    }
    case 'dsdexlocal': vars[a[0]] = await story('dexlocalseen'); return true
    case 'dsrating': vars[a[1]] = await story('dexrating', a[0]); return true
  }
  return null
}

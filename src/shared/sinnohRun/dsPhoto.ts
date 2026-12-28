// Studio photo, portrait accroché et album du photographe : instructions « ds » jouées par runScript.
import { extrasOp } from './extras'
import type { SinnohOp } from './types'

const TITLE_SLOT = 90 // tampon de texte réservé pour relire le mot tapé
const DRESSED = 2 // réponse de la fenêtre : photo prise (toute autre : annulé)

export const photoOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsphoto')) return null
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[] = []): Promise<number> => (await host.story?.(name, args)) ?? 0
  const show = async (...args: unknown[]): Promise<number> => {
    c.decision()
    return (await host.ds?.('photo', ...args)) ?? 0
  }
  switch (op) {
    case 'dsphotodress': vars[a[1]] = (await show('dress', value(a[0]))) === DRESSED ? 1 : 0; return true // [place, réponse]
    case 'dsphotoshow': { // [rang, réponse] : 0 montré, 1 aucun portrait
      const has = await story('photohas', [a[0]])
      vars[a[1]] = has ? 0 : 1
      if (has) await show('portrait')
      return true
    }
    case 'dsphotohas': vars[a[1]] = await story('photohas', [a[0]]); return true
    case 'dsphototitle': {
      await extrasOp('dsbufword', [TITLE_SLOT, a[0]], c)
      const word = state.buffers[TITLE_SLOT]
      if (word && word !== '...') await show('title', word)
      return true
    }
    case 'dsphotofull': vars[a[0]] = await story('photofull'); return true
    case 'dsphotoacc': vars[a[0]] = await story('photoacc'); return true
    case 'dsphotobackfull': vars[a[0]] = await story('photobackfull'); return true
    case 'dsphotoback': vars[a[0]] = await story('photoback'); return true
    case 'dsphotochance': vars[a[1]] = await story('photochance', [a[0]]); return true // [limite sur 100, réponse]
    case 'dsphotocount': vars[a[0]] = await story('photocount'); return true
    case 'dsphotoalbumfull': vars[a[0]] = await story('photoalbumfull'); return true
    case 'dsphototake': await show('take', a[0]); return true
    case 'dsphotoalbum': await show('album'); return true
  }
  return null
}

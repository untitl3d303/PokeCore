// Mise en scène de Johto (secousses, personnage qui tremble, lumière du Phare, arrivée des oiseaux légendaires) :
// commandes de HeartGold -> instruction « jofx » jouée par la fenêtre.
import type { IrInstr } from '../../../../shared/scriptIr'
import { JOFX } from '../../../../shared/johtoDecor'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const SHAKE = HGSS_OWN + 0x231 // (x, y, vitesse, fois)
const TREMBLE = 0x269 // jumelle : un personnage tremble sur place
const BIRD = 5 // l'oiseau légendaire, au sommet de la tour comme au fond de la grotte
const LEGEND: Record<number, number[]> = {
  0x2f3: [JOFX.bellBegin], 0x2f4: [JOFX.bellEnd], 0x2f5: [JOFX.bellRise], 0x2f7: [JOFX.glimmer], 0x2fb: [JOFX.panWait],
  0x2fd: [JOFX.leaves, 1], 0x2fe: [JOFX.leaves, 0], 0x2ff: [JOFX.waves, 1], 0x300: [JOFX.waves, 0], 0x301: [JOFX.pan, 1]
}
const WITH_ARG: Record<number, number> = { 0x2f6: JOFX.shimmer, 0x2f9: JOFX.camera, 0x2fa: JOFX.pan }

export const translateFx: Translate = ({ c, a, v, push }) => {
  const fx = (...args: number[]): undefined => push(['jofx', ...args] as IrInstr)
  if (c.cmd === SHAKE) return fx(JOFX.shake, Math.max(a[0], a[1]), a[2] * a[3])
  if (c.cmd === TREMBLE) return fx(JOFX.tremble, v(0))
  const own = c.cmd - HGSS_OWN
  if (own === 0x1cb) return fx(JOFX.flash)
  if (own === 0x2fc) { // le script l'a caché : il apparaît puis descend
    push(['joveil', BIRD, 0])
    return fx(JOFX.bird, BIRD)
  }
  if (LEGEND[own]) return fx(...LEGEND[own])
  if (WITH_ARG[own] !== undefined) return fx(WITH_ARG[own], a[0])
  return null
}

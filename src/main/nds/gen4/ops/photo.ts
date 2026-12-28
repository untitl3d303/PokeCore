// Studio photo (Platine et HeartGold), accessoires et album de HeartGold : traduction des commandes.
// Essayé avant tous les autres sujets.
import { HGSS_OWN } from '../../hgss/hgssScripts'
import { translateFashion } from './contest'
import type { Translate } from './types'

const own = (n: number): number => HGSS_OWN + n
// Boîte Mode de HeartGold : les numéros de Platine (jumelles) que translateFashion sait traduire
const FASHION = new Set([0x1d2, 0x1d3, 0x1d5, 0x1d6, 0x261, 0x273, 0x343])
const STUDIO_CMD = 0x9a // numéro propre à HeartGold de l'habillage, suivi de trois variables

const studios = new WeakMap<Buffer, boolean>()

/** Vrai si ce fichier de scripts est celui du studio de HeartGold. */
function isStudio(buf: Buffer): boolean {
  let known = studios.get(buf)
  if (known === undefined) {
    known = false
    for (let at = 0; !known && at + 8 <= buf.length; at++)
      known = buf.readUInt16LE(at) === STUDIO_CMD && [2, 4, 6].every((o) => buf.readUInt16LE(at + o) >= 0x4000)
    studios.set(buf, known)
  }
  return known
}

export const translatePhoto: Translate = (t) => {
  const { c, a, v, push } = t
  switch (c.cmd) {
    case 0xa6: return push(['dsphotodress', v(0), v(1)]) // place dans l'équipe, réponse
    case 0xa7: return push(['dsphotoshow', a[0], v(1)])
    case 0x12e: return push(['dsphotohas', a[0], v(1)])
    case 0x130: return push(['dsphototitle', v(0)])
  }
  if (!t.stdMsg) return null
  // tirage « limite sur 100 » de l'employé du studio (jumelle 0x292, que story.ts met à zéro ailleurs)
  if (c.cmd === 0x292 && isStudio(t.buf)) return push(['dsphotochance', a[0], v(1)])
  if (FASHION.has(c.cmd)) {
    const r = translateFashion({ ...t, stdMsg: undefined })
    return r === 'stop' ? null : r // noms introuvables : comportement d'avant
  }
  switch (c.cmd) {
    // mot du titre : la ROM redemande tant qu'aucun mot n'est donné
    case own(0x1ec): return isStudio(t.buf) ? push(['dsword', v(1), v(2)]) : null
    case 0x245: return isStudio(t.buf) ? push(['dsbufword', v(0), v(1)]) : null
    case own(0x267): return push(['dsphototake', a[0]])
    case own(0x268): return push(['dsphotocount', v(0)])
    case own(0x269): return push(['dsphotoalbum'])
    case own(0x26a): return push(['dsphotoalbumfull', v(0)])
    case own(0x33e): return push(['dsphotofull', v(0)])
    // cadeau de l'employé : accessoire tiré, tous les fonds déjà là ?, fond tiré
    case own(0x33f): return push(['dsphotoacc', v(0)])
    case own(0x340): return push(['dsphotobackfull', v(0)])
    case own(0x341): return push(['dsphotoback', v(0)])
  }
  return null
}

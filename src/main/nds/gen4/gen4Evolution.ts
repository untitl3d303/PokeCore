// Scène d'évolution de Platine : le fond (archive de l'oeuf, réutilisée par le jeu), les particules de la démonstration
// et les phrases, lues à leur place dans la banque des textes de combat.
import { unpacked, type NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { canvas, chars, drawScreen, fill, palette, readScreen, type Img } from './gen4UiGfx'

export interface DsEvolutionData<I> {
  bg: I
  /** Fichier de particules, en base64 (l'habillage ne transporte que du texte et des images). */
  spa: string
  texts: { evolving: string; congrats: string; stopped: string }
}

const PARTICLES = 'demo/shinka/data/particle/shinka_demo_particle.narc'
const LINES = { evolving: 915, congrats: 918, stopped: 919 }

/** null si la ROM n'a pas ces fichiers : l'écran d'évolution ordinaire reste. */
export function buildEvolution(rom: NdsRom): DsEvolutionData<Img> | undefined {
  try {
    const arc = rom.narc('demo/egg/data/egg_data.narc')
    const pal = palette(unpacked(arc[8]))
    const bg = canvas(256, 192)
    fill(bg, 0, 0, 256, 192, pal.subarray(0, 3))
    drawScreen(bg, readScreen(unpacked(arc[1])), { chars: chars(unpacked(arc[0])), pal })
    // la banque des textes de combat, reconnue comme ailleurs à l'une de ses phrases
    const bank = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find((t) => t.length > 1200 && /veut se battre/.test(t[970] ?? ''))
    if (!bank) return undefined
    const line = (i: number): string => bank[i].replace(/\{20[0-9a-f]:[^}]*\}/g, '').replace(/[\r\f]+$/, '')
    return {
      bg,
      spa: unpacked(rom.narc(PARTICLES)[0]).toString('base64'),
      texts: { evolving: line(LINES.evolving), congrats: line(LINES.congrats), stopped: line(LINES.stopped) }
    }
  } catch (e) {
    console.warn('scène d’évolution illisible', e)
    return undefined
  }
}

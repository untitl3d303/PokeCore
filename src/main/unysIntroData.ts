// Textes du début de partie de Blanc 2, lus dans la ROM (discours, nom du joueur), pour l'écran d'introduction.
import type { UnysIntroTexts } from '@shared/unysIntroFlow'
import { INTRO } from './nds/gen5/gen5Start'
import { readGen5Text } from './nds/gen5/gen5Text'
import { unysDialogue } from './nds/gen5/unysText'
import type { NdsRom } from './nds/ndsRom'

const TEXTS = 'a/0/0/2'
// lignes du fichier du discours ; 22 à 31 (le voisin) ne servent pas
const SPEECH = [6, 7, 8, 9, 10]
const [ASK_NAME, CONFIRM, AGAIN, WELCOME] = [16, 17, 18, 21]
const OUTRO = [32, 33]

export function unysIntroTexts(rom: NdsRom, profile: string, rival: string): UnysIntroTexts {
  const lines = readGen5Text(rom.narc(TEXTS)[INTRO.text])
  if (lines.length !== INTRO.lines) throw new Error('discours du début non reconnu')
  const at = (n: number): string => unysDialogue(lines[n])
  return {
    speech: SPEECH.map(at), askName: at(ASK_NAME), confirmName: [at(CONFIRM), at(AGAIN)], welcome: at(WELCOME),
    outro: OUTRO.map(at), name: profile, rival
  }
}

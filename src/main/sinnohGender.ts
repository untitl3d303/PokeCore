// Sinnoh, nouvelle partie : « garçon ou fille ? » (question lue dans la ROM) puis le choix retenu dans la partie.
import { sinnohGenderQuestion } from './nds/gen4/sinnohNewGame'
import { setSinnohGender } from './saveStore'
import { platinumRom } from './sinnohData'

export async function sinnohGender(pick?: 0 | 1): Promise<string | null> {
  if (pick !== undefined) {
    await setSinnohGender(pick)
    return null
  }
  const rom = await platinumRom()
  return rom ? sinnohGenderQuestion(rom) : null
}

// Les Balls du labo d'Orme pour la salle affichée ; null partout ailleurs, ou si l'image manque (rien ne bloque).
import { labBallCount, type JohtoLabBalls } from '../shared/johtoLabBalls'
import { sinnohZone } from '../shared/sinnoh'
import { hgssLabBalls } from './nds/hgss/hgssLabBalls'
import { isHgss } from './nds/hgss/hgssRom'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'

export async function johtoLabBalls(group: number, index: number): Promise<JohtoLabBalls | null> {
  const save = await loadSave() // fixe la région
  if (!isJohto()) return null
  const rom = await platinumRom() // en région Johto : la ROM HeartGold
  if (!rom || !isHgss(rom)) return null
  try {
    const balls = hgssLabBalls(rom, sinnohZone(group, index))
    return balls && { count: labBallCount(save.story.flags, save.party.length), balls }
  } catch (e) {
    console.error('Balls du labo :', e)
    return null
  }
}

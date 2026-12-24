// Discours d'ouverture d'une nouvelle partie de Sinnoh : lu dans la ROM Platine, envoyé à l'écran en images PNG.
// null = pas de discours (partie déjà commencée, autre région, ROM illisible) : la chambre, comme avant.
import { SINNOH_ASK_GENDER } from '../shared/sinnohLooks'
import type { RowanPayload } from '../shared/rowanIntro'
import { buildRowanIntro } from './nds/gen4/gen4RowanIntro'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'

export async function rowanIntroData(): Promise<RowanPayload | null> {
  const save = await loadSave()
  if (save.region !== 'sinnoh' || save.party.length > 0 || !save.story.flags.includes(SINNOH_ASK_GENDER)) return null
  const rom = await platinumRom()
  const built = rom && buildRowanIntro(rom)
  if (!built) return null
  const { art, tv, ...rest } = built
  return {
    kind: 'rowan',
    ...rest,
    tv: tv && { bgm: tv.bgm, back: pngUrl(tv.back), text: pngUrl(tv.text), lines: pngUrl(tv.lines), frame: pngUrl(tv.frame) },
    pseudo: save.trainerName,
    art: {
      top: art.top.map(pngUrl),
      ballBack: pngUrl(art.ballBack),
      professor: pngUrl(art.professor),
      rival: pngUrl(art.rival),
      boy: art.boy.map(pngUrl),
      girl: art.girl.map(pngUrl),
      boyShrink: art.boyShrink.map(pngUrl),
      girlShrink: art.girlShrink.map(pngUrl),
      ball: art.ball.map(pngUrl),
      creature: pngUrl({ width: art.creature.width, height: art.creature.height, rgba: art.creature.rgba })
    }
  }
}

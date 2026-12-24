// Discours d'ouverture d'une nouvelle partie de Johto : lu dans la ROM HeartGold, envoyé à l'écran en images PNG.
// null = pas de discours (partie déjà commencée, autre région, ROM illisible) : la chambre, comme avant.
import { SINNOH_ASK_GENDER } from '../shared/sinnohLooks'
import type { RowanPayload } from '../shared/rowanIntro'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { isHgss } from './nds/hgss/hgssRom'
import { buildJohtoIntro } from './nds/hgss/hgssOakIntro'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'

export async function johtoIntroData(): Promise<RowanPayload | null> {
  const save = await loadSave()
  if (save.region !== 'johto' || save.party.length > 0 || !save.story.flags.includes(SINNOH_ASK_GENDER)) return null
  const rom = await platinumRom() // en région Johto : la ROM HeartGold
  const built = rom && isHgss(rom) ? buildJohtoIntro(rom) : null
  if (!built) return null
  const { art, scene, ...rest } = built
  return {
    kind: 'johto',
    ...rest,
    johto: { ...scene, rival: save.intro?.rivalName ?? 'Silver' },
    tv: null,
    pseudo: save.trainerName,
    art: {
      top: art.top.map(pngUrl),
      ballBack: pngUrl(art.ballBack),
      ball: [],
      professor: pngUrl(art.professor),
      rival: pngUrl(art.rival),
      boy: art.boy.map(pngUrl),
      girl: art.girl.map(pngUrl),
      boyShrink: art.boyShrink.map(pngUrl),
      girlShrink: art.girlShrink.map(pngUrl),
      creature: pngUrl(art.creature),
      creatures: art.creatures!.map(pngUrl)
    }
  }
}

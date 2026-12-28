// Studio photo : l'écran d'habillage des concours, sans thème ni temps.
import { tr } from '@shared/lang/tr'
import type { StudioOpen } from '@shared/dsPhoto'
import type { Piece } from '@shared/sinnohContestVisualShow'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { dressPhase } from './sinnohContestDressScreen'
import { loadVisualPics } from './sinnohContestVisualDraw'
import { screen, type SealFont } from './sinnohSealsScreen'

/** Accessoires posés (repère de l'écran d'habillage) ; null = sorti sans photo. */
export async function studioScreen(scene: MapScene, open: StudioOpen, font: SealFont): Promise<Piece[] | null> {
  const pics = await loadVisualPics(open)
  let result: Piece[] | null = null
  await screen(scene, (close, go) => dressPhase({
    open, pics, font, go,
    studio: true,
    quit: close,
    sfx: () => void (open.art.decide >= 0 && audio.playSe(open.art.decide)),
    finish: (items) => {
      result = items
      close()
    }
  }).view, font, {
    width: 512,
    help: tr('Studio : glisser un accessoire sur le {#Mon} (clic droit : ôter), ou flèches et A pour prendre, déplacer et poser. Retour sort sans photo.', 'Studio: drag an accessory onto the {#Mon} (right click removes), or arrows and A to take, move and drop. Back leaves without a photo.')
  })
  return result
}

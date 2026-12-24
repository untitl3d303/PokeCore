// Épreuve visuelle : l'habillage, puis la présentation des quatre {#Mon}.
import { tr } from '@shared/lang/tr'
import type { VisualEnd, VisualOpen } from '@shared/sinnohContestVisualShow'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { dressPhase } from './sinnohContestDressScreen'
import { paradePhase } from './sinnohContestParade'
import { loadVisualPics } from './sinnohContestVisualDraw'
import { screen, type SealFont } from './sinnohSealsScreen'

/** Joue l'épreuve ; rend les quatre notes (joueur en premier), ou null si elle est abandonnée. */
export async function visualScreen(scene: MapScene, open: VisualOpen, font: SealFont): Promise<number[] | null> {
  const pics = await loadVisualPics(open)
  const sfx = (id: number): void => void (id >= 0 && audio.playSe(id))
  if (open.art.music >= 0) void audio.playSong(open.art.music, { loop: true })
  let result: number[] | null = null
  let timer = 0
  let gone = false
  await screen(scene, (close, go, redraw) => {
    let phase: { tick: () => void }
    const parade = (end: VisualEnd): void => {
      const made = paradePhase({
        open, end, pics, font, go,
        done: () => {
          result = end.notes
          close()
        },
        quit: close,
        sfx: () => sfx(open.art.star)
      })
      phase = made
      go(made.view)
    }
    const dress = dressPhase({
      open, pics, font, go,
      quit: close,
      sfx: () => sfx(open.art.decide),
      finish: (items) => {
        phase = { tick: () => undefined }
        void window.api.sinnohContest({ kind: 'visualEnd', items }).catch(() => null).then((end) => {
          if (gone) return
          if (end) return parade(end)
          console.error("[concours] l'habillage a été refusé")
          close()
        })
      }
    })
    phase = dress
    timer = window.setInterval(() => {
      phase.tick()
      redraw()
    }, 50)
    return dress.view
  }, font, {
    width: 512,
    help: tr('Habillage : glisser un accessoire sur le {#Mon} (clic droit : ôter), ou flèches et A pour prendre, déplacer et poser. Ensuite : A ou clic. Retour annule.', 'Dressing: drag an accessory onto the {#Mon} (right click removes), or arrows and A to take, move and drop. Then: A or click. Back cancels.')
  })
  gone = true
  window.clearInterval(timer)
  audio.stopSong(200)
  return result
}

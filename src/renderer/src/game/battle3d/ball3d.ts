// Lancer de Ball dans la scène 3D : envoi, rappel, capture. La séquence vient de la ROM (voir shared/n3ds/ballEffect),
// ses bruitages avec. Rend une promesse tenue à la fin ; null si la Ball ne se charge pas (l'appelant continue).
import { ballCode, type BallPlay } from '@shared/n3ds/ballEffect'
import type { Actor, Actors } from '@shared/n3ds/effectTypes'
import { playEffectSound } from '../../audio/gen7Sound'
import { playEffect, type Playback } from '../../game3d/effects'
import { actorOf } from '../../game3d/effects/actors'
import { home } from '../../game3d/battle/places'
import type { Stage3d } from './stage3d'
import { keyOf } from './spots'

/** image de l'envoi où le {#Mon} sort de la Ball, et image du rappel où il est rentré */
const OUT = 18
const IN = 40

export interface BallRequest extends BallPlay {
  /** place du {#Mon} concerné (0 à 3) */
  pos: number
}

export async function playBall(stage: Stage3d, req: BallRequest, out: () => void): Promise<void> {
  const key = keyOf(req.pos)
  const effect = await stage.effects.load(ballCode(req))
  const mon = stage.engine.mon(key)
  if (!effect || !mon || stage.gone) return
  const other = keyOf(req.pos % 2 ? 0 : 1)
  const mine = actorOf(mon)
  const facing = stage.engine.mon(other)
  const across: Actor = facing ? actorOf(facing) : { position: home(stage.layout, other, null).position, height: mine.height }
  // capture : le lanceur est en face du {#Mon} visé ; envoi et rappel : le {#Mon} est « celui qui agit »
  const actors: Actors = req.op === 'capture' ? { attacker: across, defender: mine } : { attacker: mine, defender: across }
  const targets = req.op === 'capture' ? { attacker: facing ? other : key, defenders: [key] } : { attacker: key, defenders: [] as string[] }
  let playing: Playback
  if (req.op === 'recall') {
    // la séquence 1013 agit sur le camp visé : le {#Mon} rappelé y est mis, face à la place d'en face
    playing = playEffect(stage.engine, effect, { attacker: facing ? other : key, defenders: [key] }, {
      actors: { attacker: across, defender: mine },
      camera: false,
      keepAttacker: true,
      onFrame: (f) => f === IN && stage.conceal(key),
      onSound: (id, volume) => void playEffectSound(id, { volume })
    })
  } else {
    playing = playEffect(stage.engine, effect, targets, {
      actors,
      camera: req.op === 'capture',
      keep: req.op === 'send',
      keepAttacker: true,
      onFrame: (f) => req.op === 'send' && f === OUT && out(),
      onSound: (id, volume) => void playEffectSound(id, { volume })
    })
  }
  stage.playing(playing)
  await playing.done
  if (stage.gone) return
  if (req.op === 'recall' || req.caught) stage.conceal(key)
  else if (req.op === 'capture') stage.reveal(key)
}

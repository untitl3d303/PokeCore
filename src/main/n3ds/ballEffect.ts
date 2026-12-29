// « Charger un lancer de Ball » : les séquences mises bout à bout, leurs ressources et le modèle de la Ball.
import { ballEntry, ballParts, BALL_MODELS, BALL_RESOURCE, joinBall, type BallPlay } from '../../shared/n3ds/ballEffect'
import { parseSequence } from '../../shared/n3ds/effectSequence'
import type { Effect } from '../../shared/n3ds/effectTypes'
import { openEffects, readEffectModel, readResources } from './effectLoad'
import { openGarc } from './garc'
import type { Rom3ds } from './rom'

export function loadBallEffect(rom: Rom3ds, code: number, play: BallPlay): Effect {
  const archives = openEffects(rom)
  const parts = ballParts(play).map((id) => parseSequence(archives.sequences.get(id)))
  const bad = parts.find((p) => p.error)
  if (bad) throw new Error(`Ball : ${bad.error}`)
  const effect = readResources(archives, { id: code, sequence: joinBall(parts, play), particles: {}, models: {}, motions: {}, missing: [] })
  // conteneur « CM » : nombre de morceaux puis leurs débuts ; le premier est le paquet du modèle
  const box = openGarc(rom, BALL_MODELS).get(ballEntry(play.ball))
  const view = new DataView(box.buffer, box.byteOffset, box.byteLength)
  const ball = box[0] === 0x43 && box[1] === 0x4d ? readEffectModel(box.subarray(view.getUint32(4, true), view.getUint32(8, true))) : null
  if (!ball) throw new Error(`modèle de la Ball ${play.ball} illisible`)
  effect.models[BALL_RESOURCE] = ball
  effect.missing = effect.missing.filter((n) => n !== BALL_RESOURCE)
  return effect
}

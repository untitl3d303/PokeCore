// Films de voyage de Johto : le train (départ, arrivée à quai, campagne) et la traversée de l'Aquaria, avec leurs bruits.
// Les images arrivent plan par plan du processus principal ; le suivant est demandé pendant qu'on montre le courant.
import { JOHTO_TRAIN_BGM } from '@shared/johtoSongs'
import type { JohtoSceneAsk, TrainShot } from '@shared/johtoScenes'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { openScreen, type Screen } from './johtoScreen'

const SHOTS = 3
const ASK_MS = 15000 // au-delà, le plan est sauté : le joueur ne reste jamais devant un écran noir

const within = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), ms))])

function play(screen: Screen, shot: TrainShot): Promise<void> {
  return new Promise((done) => {
    let i = 0
    if (shot.soundAt === undefined) void audio.playSe(shot.sound)
    else setTimeout(() => void (screen.gone() || audio.playSe(shot.sound)), shot.soundAt)
    const next = (): void => {
      if (screen.gone() || i >= shot.frames.length) return done()
      screen.show(shot.frames[i++])
      setTimeout(next, shot.frameMs)
    }
    next()
  })
}

const askShot = (ask: Extract<JohtoSceneAsk, { kind: 'train' | 'boat' }>): Promise<TrainShot | null> => within(window.api.johtoScene(ask), ASK_MS)

/** La traversée : un seul plan, le bateau qui quitte le port. */
export async function playJohtoBoat(scene: MapScene, way: number): Promise<void> {
  const screen = openScreen(scene)
  if (!screen) return
  try {
    const shot = await askShot({ kind: 'boat', way })
    if (shot && !screen.gone()) await play(screen, shot)
  } finally {
    await screen.close()
  }
}

export async function playJohtoTrain(scene: MapScene, way: number): Promise<void> {
  const screen = openScreen(scene)
  if (!screen) return
  try {
    const ask = (shot: number): Promise<TrainShot | null> => askShot({ kind: 'train', way, shot })
    let coming = ask(0)
    for (let k = 0; k < SHOTS && !screen.gone(); k++) {
      const shot = await coming
      if (k + 1 < SHOTS) coming = ask(k + 1)
      if (!shot || screen.gone()) continue
      if (k === SHOTS - 1) void audio.playSong(JOHTO_TRAIN_BGM, { loop: false, fadeMs: 200 })
      await play(screen, shot)
    }
  } finally {
    await screen.close()
  }
}

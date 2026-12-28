// Films, studio photo, murs et ascenseurs de Johto : côté fenêtre.
import { audio } from '../../audio'
import { isCycling, setCycling } from '../bikeState'
import { clearDsRoad, setDsRoad } from '../dsRoad'
import { setBox } from '../sinnohBoxStore'
import { ELEVATOR_LOOP } from './shakes'
import type { HostDeps, HostPart } from './types'

const TICK = 1000 / 30
const SE_ELEVATOR = 1553 // SEQ_SE_DP_ELEBETA2 (numéro de HeartGold, pas celui de Platine)
const SE_DING = 1521 // SEQ_SE_DP_PINPON

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

// durée d'un tour des lampes : la même qu'à Sinnoh (supposé)
async function elevator(loops: number): Promise<void> {
  try {
    void audio.playSe(SE_ELEVATOR)
    await wait(ELEVATOR_LOOP * loops * TICK)
    audio.stopSe()
    await wait((await audio.playSe(SE_DING)) * 1000)
  } catch (e) {
    console.error('[johto] ascenseur :', e)
  }
}

// arrivée de Ho-Oh ou de Lugia : sans film (panne, scène muette), le script continue vers le combat
async function legendFilm(scene: number, d: HostDeps): Promise<number> {
  const box = d.silent ? null : d.scene()?.game.canvas.parentElement
  if (!box) return 0
  try {
    const [data, { playLegendFilm }] = await Promise.all([window.api.sinnohContest({ kind: 'legend', scene }), import('../johtoLegendFilmScreen')])
    return data ? await playLegendFilm(data, box) : 0
  } catch (e) {
    console.error('[film légendaire]', e)
    return 0
  }
}

export const johtoFilmsHost: HostPart = (op, args, d) => {
  if (op === 'jfRoad') {
    if (Number(args[0]) !== 1) clearDsRoad()
    else {
      setDsRoad(true, String(args[1]))
      if (!isCycling()) { // partie reprise sur la piste : le joueur est rendu en selle
        setCycling(true, 'ds')
        if (!d.silent) d.scene()?.refreshPose()
      }
    }
    return 0
  }
  if (op === 'jfLegend') return legendFilm(Number(args[0]), d)
  if (op === 'jfElevator') {
    setBox(2, null)
    return d.silent ? 0 : elevator(Number(args[0])).then(() => 0)
  }
  return null
}

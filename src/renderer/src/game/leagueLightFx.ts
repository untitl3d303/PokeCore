// Lumières de la Ligue (special 417, Rouge Feu / Vert Feuille) : la boucle de palettes dessinée sur la carte.
// Images et durées dans le cache (scriptIr.light), règles dans shared/kantoSpecials.
import { lightStart, lightTick, type LeagueLight } from '@shared/kantoSpecials'
import type MapScene from './MapScene'

export interface LeagueLightFx {
  flag: (flag: number, on: boolean) => void // drapeaux temporaires posés par le script en cours
  stop: () => void
}

export function startLeagueLight(light: LeagueLight, flags: Iterable<number>, scene: () => MapScene | null): LeagueLightFx {
  const set = new Set(flags)
  const img = new Image()
  img.src = `data:image/png;base64,${light.png}`
  let state = lightStart(light.timers)
  let painted = ''
  let drawnOn: MapScene | null = null
  const paint = (): void => {
    const sc = scene()
    if (!sc || !img.complete || (painted === String(state.frame) && drawnOn === sc)) return
    if (!sc.paintLight(img, light, state.frame)) return
    painted = String(state.frame)
    drawnOn = sc
  }
  const timer = window.setInterval(() => {
    state = lightTick(state, light.timers, (n) => set.has(n))
    paint()
  }, 1000 / 60)
  return {
    flag: (n, on) => void (on ? set.add(n) : set.delete(n)),
    stop: () => window.clearInterval(timer)
  }
}

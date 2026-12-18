// Éclairs de l'orage (météo 5) et de l'averse (13). Cycle : attente (6 à 12 s), 1 ou 2 éclairs courts, parfois un long
// éclair ; le tonnerre n'est joué que pour le dernier éclair du cycle, après un délai tiré au hasard. L'éclair est le cran
// de teinte `flash` de la ROM (data.thunder) : posé d'un coup, puis retour au cran de repos (d'un coup pour les courts,
// en fondu pour le long). Les durées sont celles de la fonction de l'orage du jeu ; cran, fondu, attentes et bruitages sont lus
// dans la ROM (main/gbaRain.ts).
import type { WeatherThunder } from './weather'

type Step = 'wait' | 'cycle1' | 'cycle2' | 'short' | 'tryNew' | 'waitShort' | 'initLong' | 'waitLong' | 'fadeLong' | 'endLong'

export interface ThunderState {
  step: Step
  timer: number
  long: boolean
  shorts: number
  enqueued: boolean
  soundTimer: number
}

export const newThunder = (): ThunderState => ({ step: 'cycle1', timer: 0, long: false, shorts: 0, enqueued: false, soundTimer: 0 })

export interface ThunderOut {
  gamma?: { index: number; target: number; delay: number } // nouveau cran de teinte (index = cran affiché tout de suite)
  sound?: number
}

// Une image. rand(n) = entier 0..n-1 ; fadeDone : la teinte est revenue à son cran visé (le fondu est fini).
export function stepThunder(s: ThunderState, th: WeatherThunder, rand: (n: number) => number, fadeDone: boolean): ThunderOut {
  const out: ThunderOut = {}
  // tonnerre en attente
  if (s.enqueued) {
    if (s.soundTimer === 0) {
      out.sound = th.sounds[rand(2)]
      s.enqueued = false
    } else s.soundTimer--
  }
  const enqueue = (frames: number): void => {
    if (s.enqueued) return
    s.soundTimer = rand(frames)
    s.enqueued = true
  }
  const flash = (): void => void (out.gamma = { index: th.flash, target: th.flash, delay: th.fadeDelay })
  const rest = (): void => void (out.gamma = { index: th.base, target: th.base, delay: th.fadeDelay })
  switch (s.step) {
    case 'wait':
      if (--s.timer === 0) s.step = 'cycle1'
      break
    case 'cycle1':
      s.long = rand(2) === 1
      s.step = 'cycle2'
      break
    case 'cycle2':
      s.shorts = rand(2) + 1
      s.step = 'short'
      break
    case 'short':
      flash()
      if (!s.long && s.shorts === 1) enqueue(th.waits[0])
      s.timer = rand(3) + 6
      s.step = 'tryNew'
      break
    case 'tryNew':
      if (--s.timer === 0) {
        rest()
        if (--s.shorts !== 0) {
          s.timer = rand(16) + 60
          s.step = 'waitShort'
        } else if (!s.long) {
          s.timer = rand(360) + 360
          s.step = 'wait'
        } else s.step = 'initLong'
      }
      break
    case 'waitShort':
      if (--s.timer === 0) s.step = 'short'
      break
    case 'initLong':
      s.timer = rand(16) + 60
      s.step = 'waitLong'
      break
    case 'waitLong':
      if (--s.timer === 0) {
        enqueue(th.waits[1])
        flash()
        s.timer = rand(16) + 30
        s.step = 'fadeLong'
      }
      break
    case 'fadeLong':
      if (--s.timer === 0) {
        out.gamma = { index: th.flash, target: th.base, delay: th.fadeDelay }
        s.step = 'endLong'
      }
      break
    case 'endLong':
      if (fadeDone) {
        s.timer = rand(360) + 360
        s.step = 'wait'
      }
      break
  }
  return out
}

import { useSyncExternalStore } from 'react'

// Vitesse x2 de tout le jeu pour les tests (F4 ou menu F9) : seulement en développement, jamais chez les joueurs.
// L'horloge de la page avance deux fois plus vite : marche, combats, textes, scripts, animations. Le son garde sa vitesse
// et l'heure réelle (Date) ne change pas. Gardé dans localStorage : la fenêtre du menu et celle du jeu voient le même réglage.
export const DEV_SPEED_KEY = 'pokecoop.dev.speed2'
export const DEV_SPEED = 2

// Horloge accélérable : continue quand la vitesse change (jamais de saut ni de retour en arrière).
export function createClock(start: number): { at: (real: number) => number; setRate: (rate: number, real: number) => void } {
  let rate = 1
  let real0 = start
  let game0 = start
  const at = (real: number): number => game0 + (real - real0) * rate
  return {
    at,
    setRate: (next, real) => {
      game0 = at(real)
      real0 = real
      rate = next
    }
  }
}

// Les appuis (event.timeStamp) à l'heure du jeu : sans ça, après un passage en x2, l'horloge du jeu reste en avance et les
// dialogues prennent chaque appui pour un appui fait avant la page : ils ne se ferment plus.
export function shiftEvents(proto: Event, at: (real: number) => number): void {
  const real = Object.getOwnPropertyDescriptor(proto, 'timeStamp')?.get
  if (!real) return
  Object.defineProperty(proto, 'timeStamp', { configurable: true, enumerable: true, get(this: Event) { return at(real.call(this) as number) } })
}

const load = (): boolean => {
  if (!import.meta.env.DEV) return false
  try {
    return localStorage.getItem(DEV_SPEED_KEY) === '1'
  } catch {
    return false
  }
}
let on = load()
const subs = new Set<() => void>()
export const getDevSpeed = (): boolean => on
const put = (next: boolean): void => {
  on = next
  subs.forEach((f) => f())
}

export function toggleDevSpeed(): void {
  if (!import.meta.env.DEV) return
  put(!on)
  try {
    localStorage.setItem(DEV_SPEED_KEY, on ? '1' : '0')
  } catch {
    // stockage bloqué : le réglage vaut pour cette fenêtre seulement
  }
}

export function useDevSpeed(): boolean {
  return useSyncExternalStore((f) => {
    subs.add(f)
    return () => subs.delete(f)
  }, getDevSpeed)
}

// À appeler une fois au lancement, avant le jeu : remplace l'horloge et les minuteries de la page.
export function installDevSpeed(): void {
  if (!import.meta.env.DEV) return
  const realNow = performance.now.bind(performance)
  const [raf, timeout, interval] = [window.requestAnimationFrame.bind(window), window.setTimeout.bind(window), window.setInterval.bind(window)]
  const clock = createClock(realNow())
  const wait = (ms?: number): number => (ms ?? 0) / (on ? DEV_SPEED : 1)
  performance.now = () => clock.at(realNow())
  shiftEvents(Event.prototype, clock.at)
  // instant du son entendu (danse des concours) : comparé à performance.now, donc à la même heure
  const heard = AudioContext.prototype.getOutputTimestamp
  AudioContext.prototype.getOutputTimestamp = function () {
    const t = heard.call(this)
    return { contextTime: t.contextTime, performanceTime: t.performanceTime && clock.at(t.performanceTime) }
  }
  window.requestAnimationFrame = (f) => raf((t) => f(clock.at(t)))
  window.setTimeout = ((f: TimerHandler, ms?: number, ...a: unknown[]) => timeout(f, wait(ms), ...a)) as typeof window.setTimeout
  window.setInterval = ((f: TimerHandler, ms?: number, ...a: unknown[]) => interval(f, wait(ms), ...a)) as typeof window.setInterval
  // animations CSS (menus, combats) : même vitesse, y compris celles qui commencent plus tard
  const css = (): void => document.getAnimations().forEach((a) => a.playbackRate !== (on ? DEV_SPEED : 1) && (a.playbackRate = on ? DEV_SPEED : 1))
  for (const k of ['animationstart', 'transitionrun']) document.addEventListener(k, () => on && css(), true)
  const apply = (): void => {
    clock.setRate(on ? DEV_SPEED : 1, realNow())
    css()
  }
  subs.add(apply)
  apply()
  window.addEventListener('storage', (e) => {
    if (e.key === DEV_SPEED_KEY) put(load())
  })
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F4' || e.altKey || e.repeat) return
    e.preventDefault()
    toggleDevSpeed()
  })
}

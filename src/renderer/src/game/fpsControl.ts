import type Phaser from 'phaser'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { FPS_MAX } from '@shared/perf'
import { createFramePacer, vsyncDivisor } from '@shared/framePacer'

// Limite d'images par seconde du jeu Phaser, changée en direct (Phaser ne le prévoit qu'au démarrage :
// on met la boucle en pause, on change la limite, on la relance).
let active: Phaser.Game | null = null
export const activeGame = (): Phaser.Game | null => active

type Loop = {
  lastTime: number
  skipHitch: boolean // prochaine image : ne compter qu'une image normale (notre ajout)
  fpsLimit: number
  hasFpsLimit: boolean
  _limitRate: number
  running: boolean
  sleep: () => void
  wake: (seamless?: boolean) => void
  step: (time: number) => void
  stepLimitFPS: (time: number) => void
  due: number // prochaine échéance du limiteur (notre ajout)
  vsync: boolean // vsync active : cadence calée sur l'écran (notre ajout)
  raf: {
    isRunning: boolean
    callback: (time: number) => void
    start: (callback: (time: number) => void) => void
    stop: () => void
  }
}

// Une préparation (nouvelle carte) vient de retarder l'image : Phaser étalerait ce retard sur les 10 images suivantes
// et le joueur marcherait deux fois trop vite. On l'oublie : la marche reprend à vitesse normale.
export function dropHitch(): void {
  if (active) (active.loop as unknown as Loop).skipHitch = true
}

// Limiteur de Phaser : il remet son compteur à zéro à chaque image, donc une limite proche de la fréquence de
// l'écran (60 sur un écran 60 Hz) saute une image sur deux au hasard. Le nôtre vise des échéances régulières
// avec une marge, et chaque image dessinée reçoit le vrai temps écoulé (mouvements fluides).
// L'heure vient de performance.now() et pas de l'horodatage de requestAnimationFrame : sans vsync, ce dernier
// peut rester identique d'une image à l'autre (temps qui n'avance plus = personnage figé).
// Avec vsync, c'est le cadenceur (src/shared/framePacer.ts) qui choisit : une image toutes les n de l'écran,
// avec l'heure du rafraîchissement (régulière) pour que chaque pas avance d'autant que l'image reste affichée.
function patchLimiter(loop: Loop): void {
  const pacer = createFramePacer()
  const forget = (time: number, frameMs: number): void => {
    if (!loop.skipHitch) return
    loop.skipHitch = false
    if (frameMs > 0) loop.lastTime = Math.max(loop.lastTime, time - frameMs)
  }
  loop.stepLimitFPS = function (rafTime: number): void {
    if (loop.vsync) {
      if (!pacer.tick(rafTime, this._limitRate)) return
      const refresh = pacer.refreshMs()
      forget(rafTime, refresh * vsyncDivisor(this._limitRate, refresh))
      this.step(rafTime)
      return
    }
    const time = performance.now()
    const rate = this._limitRate
    if (time < loop.due - Math.min(2, rate * 0.25)) return
    loop.due = time - loop.due > rate ? time + rate : loop.due + rate // trop en retard : on repart d'ici
    forget(time, rate)
    this.step(time)
  }
}

// Sans vsync, requestAnimationFrame ne marche plus avec un limiteur : dès qu'une image est sautée (rien de
// dessiné), Chromium ralentit tout et on retombe à ~56 images/s (mesuré : 8000 sans limiteur, 56 avec).
// On remplace alors le moteur de la boucle par une minuterie : setTimeout tant que l'échéance est loin,
// puis MessageChannel (sans le délai minimal de 4 ms de setTimeout) pour la tomber pile (~490 sur 500).
function useTimerDriver(loop: Loop): void {
  const raf = loop.raf
  const ch = new MessageChannel()
  let gen = 0 // une relance (stop puis start) invalide les rappels en attente de l'ancienne boucle
  let timer = 0
  const run = (g: number): void => {
    if (!raf.isRunning || g !== gen) return
    try {
      raf.callback(performance.now())
    } catch (e) {
      // une image qui plante ne doit pas arrêter la boucle (sinon écran figé / noir pour toujours)
      console.error('[boucle] image en erreur', e)
    }
    schedule(g)
  }
  ch.port1.onmessage = (e: MessageEvent<number>) => run(e.data)
  const schedule = (g: number): void => {
    if (!raf.isRunning || g !== gen) return
    const wait = loop.due - performance.now()
    if (wait > 3) timer = window.setTimeout(() => run(g), wait - 2)
    else ch.port2.postMessage(g)
  }
  raf.start = (callback): void => {
    if (raf.isRunning) return
    raf.callback = callback
    raf.isRunning = true
    schedule(++gen)
  }
  raf.stop = (): void => {
    raf.isRunning = false
    gen++
    clearTimeout(timer)
  }
}

// vsync réellement active pendant cette exécution (réglage lu au démarrage d'Electron)
let vsyncActive: Promise<boolean> | null = null
const getVsync = (): Promise<boolean> =>
  (vsyncActive ??= window.api.getPerf().then((s) => s.active.vsync, () => true))

const patched = new WeakSet<object>()

function applyLimit(game: Phaser.Game, wanted: number): void {
  const limit = wanted > 0 ? Math.min(wanted, FPS_MAX) : FPS_MAX // 0 = « Max » : toujours notre limiteur
  const loop = game.loop as unknown as Loop
  if (!patched.has(loop)) {
    patched.add(loop)
    loop.due = 0
    loop.skipHitch = false
    loop.vsync = false
    patchLimiter(loop)
  }
  if (loop.fpsLimit === limit) return
  const wasRunning = loop.running
  if (wasRunning) loop.sleep()
  loop.fpsLimit = limit
  loop.hasFpsLimit = limit > 0
  loop._limitRate = limit > 0 ? 1000 / limit : 0
  if (wasRunning) loop.wake(true)
}

export function bindFps(game: Phaser.Game): () => void {
  active = game
  const apply = (): void => applyLimit(game, getDisplay().fpsLimit)
  apply()
  let gone = false
  void getVsync().then((vsync) => {
    if (gone) return
    const loop = game.loop as unknown as Loop
    if (vsync) {
      loop.vsync = true
      return
    }
    const wasRunning = loop.running
    if (wasRunning) loop.sleep()
    useTimerDriver(loop)
    if (wasRunning) loop.wake(true)
  })
  const unsub = subscribeDisplay(apply)
  return () => {
    gone = true
    unsub()
    if (active === game) active = null
  }
}

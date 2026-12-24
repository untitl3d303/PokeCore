// La marmite à l'écran : décompte, touillage à la souris ou aux flèches, images cadencées par l'horloge réelle
// (un ordinateur lent dessine moins, la cuisson ne ralentit pas). Renvoie null si la cuisson est abandonnée.
import { tr } from '@shared/lang/tr'
import type { CookArt } from '@shared/sinnohPoffinBox'
import { TICK_MS, newPot, potStep, type PotEvent } from '@shared/sinnohPoffinStir'
import { audio } from '../audio'
import type MapScene from './MapScene'
import type { CookPics } from './sinnohPoffinCook'
import { CENTER, paintPot, type Effect } from './sinnohPoffinPotDraw'
import { screen, type SealFont, type View } from './sinnohSealsScreen'

const KEY_PUSH = 20 // pixels par image quand une flèche est tenue
const LEFT = 37
const RIGHT = 39
const INNER = 16 // trop près du centre : la moitié de l'élan
const OUTER = 88 // hors de la marmite : rien
const CATCH_UP = 15 // images rattrapées au plus d'un coup (fenêtre cachée : le temps s'arrête)
const MOUSE_GAIN = 1.6 // un tour par seconde suffit, même au dernier temps

export interface PotRun {
  frames: number
  burns: number
  spills: number
}

export async function playPot(scene: MapScene, opt: { art: CookArt; pics: CookPics; font: SealFont; start: () => Promise<boolean> }): Promise<PotRun | null> {
  const { art, pics } = opt
  const pot = newPot()
  const sfx = (id: number): void => void (id >= 0 && audio.playSe(id))
  const held = { left: false, right: false }
  let pushed = 0 // chemin fait à la souris, pas encore donné à la marmite
  let spoon: number | null = null // angle de la souris autour de la marmite
  let count = 0 // images du décompte (30 par chiffre)
  let started = false
  let asking = false // « abandonner ? »
  let over = 0 // images après la fin
  let result: PotRun | null = null
  let effects: Effect[] = []
  let message = { text: '', left: 0 }
  let timer = 0
  let gone = false // fenêtre fermée : plus d'horloge

  const react = (ev: PotEvent): void => {
    const s = art.sounds
    const phase = Math.min(2, pot.phase)
    if (ev === 'turn') sfx(s.turn[phase])
    else if (ev === 'arrow') sfx(s.arrow)
    else if (ev === 'spill' || ev === 'burn' || ev === 'smoke') {
      sfx(ev === 'spill' ? s.spill[phase] : s.burn[phase])
      effects.push({ kind: ev, phase, age: 0 })
      message = { text: art.texts.warnings[ev === 'spill' ? 'spill' : 'smoke'][phase], left: 45 }
    } else if (ev === 'done') sfx(s.finish)
  }

  await screen(scene, (close, _go, redraw) => {
    const tick = async (): Promise<void> => {
      if (!started) {
        if (count % 30 === 0 && count < 90) sfx(art.sounds.count)
        if (++count === 90) {
          sfx(art.sounds.go)
          window.clearInterval(timer)
          if (!(await opt.start())) return close()
          if (gone) return
          started = true
          run()
        }
        return
      }
      if (pot.phase >= 3) {
        if (++over === 45) {
          result = { frames: pot.frames, burns: pot.stir.burns, spills: pot.stir.spills }
          close()
        }
        return
      }
      const arrows = (held.right ? KEY_PUSH : 0) - (held.left ? KEY_PUSH : 0)
      const move = arrows || pushed
      pushed = 0
      potStep(pot, move, Math.random).forEach(react)
      if (arrows) spoon = pot.angle * ((Math.PI * 2) / 0x10000)
      effects = effects.filter((e) => ++e.age < 30)
      if (message.left) message.left--
    }
    /** Autant d'images que le temps écoulé en demande, puis un seul dessin. */
    const run = (): void => {
      window.clearInterval(timer)
      let last = performance.now()
      let owed = 0
      timer = window.setInterval(() => {
        const now = performance.now()
        owed = Math.min(CATCH_UP, owed + (now - last) / TICK_MS)
        last = now
        if (asking || owed < 1) return
        const n = Math.floor(owed)
        owed -= n
        const share = pushed / n // le geste de la souris réparti sur les images dues
        for (let i = 0; i < n; i++) {
          if (started && pot.phase < 3) pushed = share
          void tick()
        }
        redraw()
      }, TICK_MS / 2)
    }
    const leave = (): void => {
      if (!started) return count < 90 ? close() : undefined // la baie est en train de partir
      if (pot.phase < 3) asking = true
    }
    const view: View = {
      spots: () => (asking ? [{ id: 'yes', x: 64, y: 110, w: 56, h: 22 }, { id: 'no', x: 136, y: 110, w: 56, h: 22 }] : [{ id: 'quit', x: 4, y: 168, w: 62, h: 20 }]),
      paint: (pen) => paintPot(pen, { art, pics, pot, count: started ? -1 : count, over: pot.phase >= 3, effects, message: message.left ? message.text : '', spoon, asking }),
      act: (id) => {
        if (id === 'yes') close()
        else if (id === 'no') asking = false
        else leave()
      },
      back: () => (asking ? void (asking = false) : leave()),
      hold: (code, down) => {
        if (asking || (code !== LEFT && code !== RIGHT)) return false
        held[code === LEFT ? 'left' : 'right'] = down
        return true
      },
      pointer: (x, y, down) => {
        const dx = x - CENTER.x
        const dy = y - CENTER.y
        const r = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)
        if (!down || asking || !started) return void (spoon = down ? angle : null)
        if (spoon !== null) {
          const turn = Math.atan2(Math.sin(angle - spoon), Math.cos(angle - spoon))
          if (r <= OUTER) pushed += turn * r * MOUSE_GAIN * (r < INNER ? 0.5 : 1)
        }
        spoon = angle
      }
    }
    run()
    return view
  }, opt.font, {
    width: 512,
    help: tr('Souris : tourne autour de la marmite, bouton enfoncé. Clavier : tiens → ou ← pour tourner dans ce sens, lâche pour ralentir.', 'Mouse: circle the pot with the button held. Keys: hold → or ← to stir that way, let go to slow down.')
  })
  gone = true
  window.clearInterval(timer)
  return result
}

// Objets animés du décor de Johto : côté fenêtre. Aucun effet ne bloque un script : sans image ou sans carte, il passe.
import type Phaser from 'phaser'
import type { DecorPiece } from '@shared/johtoDecor'
import type { JohtoProps } from '@shared/johtoProps'
import { SPIN_FIRST } from '@shared/spinTiles'
import { audio } from '../../audio'
import { romImage, stageOf } from '../johtoDecor'
import type { HostPart } from './types'

const TICK = 1000 / 30
const FLOOR = 0.00005 // sur le sol, sous les personnages
const OVER = 150 // voile devant tout

const arrows = new WeakMap<Phaser.Scene, DecorPiece[][]>()
const wings = new WeakMap<Phaser.Scene, () => void>() // plume restée à l'écran

/** Joue les images au point (x, y) ; `loop` : jusqu'à l'appel de la fonction rendue. */
function play(scene: Phaser.Scene, frames: DecorPiece[], x: number, y: number, depth: number, loop = false): { done: Promise<void>; stop: () => void } {
  let image: Phaser.GameObjects.Image | null = null
  let over = false
  let finish = (): void => {}
  const done = new Promise<void>((resolve) => { finish = resolve })
  const stop = (): void => {
    over = true
    image?.destroy()
    image = null
    finish()
  }
  let current = 0
  const show = (n: number): void => {
    if (over) return
    if (!scene.sys.isActive() || (!loop && n >= frames.length) || !frames.length) return stop()
    const p = frames[n % frames.length]
    current = n
    romImage(scene, p.pngBase64, (key) => {
      if (over || current !== n) return // chargée trop tard
      image?.destroy()
      image = scene.add.image(x - p.ax, y - p.ay, key).setOrigin(0, 0).setDepth(depth)
    })
    setTimeout(() => show(n + 1), TICK)
  }
  show(0)
  return { done, stop }
}

export function startJohtoArrows(scene: Phaser.Scene, props: JohtoProps | undefined): void {
  if (!props?.arrows) return void arrows.delete(scene)
  arrows.set(scene, props.arrows)
  // chargées d'avance : la première glissade les montre
  for (const frames of props.arrows) for (const p of frames) romImage(scene, p.pngBase64, () => {})
}

/** Le joueur arrive sur la case (x, y) de comportement `beh` : la dalle flèche de Jadielle s'allume. */
export function stepJohtoArrow(scene: Phaser.Scene, x: number, y: number, beh: number, tile: number): void {
  const frames = arrows.get(scene)?.[beh - SPIN_FIRST]
  if (frames) play(scene, frames, (x + 0.5) * tile, (y + 0.5) * tile, FLOOR)
}

// l'objet est posé à la place du joueur (milieu de sa case : 8 points au-dessus de ses pieds)
const atPlayer = (scene: Phaser.Scene, frames: DecorPiece[], loop = false): ReturnType<typeof play> | null => {
  const hero = stageOf(scene)?.sprite(255)
  return hero ? play(scene, frames, hero.x, hero.y - 8, hero.depth + 0.0001, loop) : null
}

// voile rouge ajouté à l'écran : force 0 à 12 puis retour (sur 16), une valeur par image, deux fois
async function alarm(scene: Phaser.Scene, pngBase64: string): Promise<void> {
  const steps = [...Array.from({ length: 13 }, (_, i) => i), ...Array.from({ length: 12 }, (_, i) => 11 - i)]
  let image: Phaser.GameObjects.Image | null = null
  romImage(scene, pngBase64, (key) => {
    image = scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(OVER).setBlendMode('ADD').setAlpha(0)
  })
  for (const k of [...steps, ...steps]) {
    if (!scene.sys.isActive()) break
    const view = scene.cameras.main.worldView
    const shown = image as Phaser.GameObjects.Image | null
    shown?.setPosition(view.x, view.y).setDisplaySize(view.width, view.height).setAlpha(k / 16)
    await new Promise((next) => setTimeout(next, TICK))
  }
  const shown = image as Phaser.GameObjects.Image | null
  shown?.destroy()
}

export const johtoPropsHost: HostPart = (op, args, d) => {
  if (op !== 'jpTrap' && op !== 'jpAlarm' && op !== 'jpWing') return null
  const scene = d.silent ? null : d.scene()
  const props = stageOf(scene)?.decor?.props
  if (!scene || !props) return 0
  const run = async (): Promise<number> => {
    if (op === 'jpTrap') {
      const trap = props.traps?.[Number(args[0])]
      if (!trap) return 0
      void audio.playSe(trap.sound)
      await atPlayer(scene, trap.frames)?.done
    } else if (op === 'jpAlarm' && props.alarm) {
      void audio.playSe(props.alarm.sound)
      await alarm(scene, props.alarm.pngBase64)
    } else if (op === 'jpWing' && props.wing) {
      const [appear, hold, leave] = props.wing.phases
      wings.get(scene)?.()
      wings.delete(scene)
      if (Number(args[1]) === 1) {
        void audio.playSe(props.wing.sound)
        await atPlayer(scene, appear)?.done
        const held = atPlayer(scene, hold, true)
        if (held) wings.set(scene, held.stop)
      } else await atPlayer(scene, leave)?.done
    }
    return 0
  }
  return run().catch((e) => {
    console.error('[johto] effet de décor :', e)
    return 0
  })
}

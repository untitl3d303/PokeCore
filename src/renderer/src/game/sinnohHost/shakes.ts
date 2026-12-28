// Secousses, ascenseurs, piste cyclable et petits effets de scène : côté fenêtre.
import { audio } from '../../audio'
import { isCycling, setCycling } from '../bikeState'
import { setDsRoad } from '../dsRoad'
import type MapScene from '../MapScene'
import { setBox } from '../sinnohBoxStore'
import type { HostPart } from './types'

const TICK = 1000 / 30 // la console compte 30 images par seconde sur le terrain
const SE_SHAKE = 1749 // SEQ_SE_DP_CLIMAX09
const SE_BLAST = 1628 // SEQ_SE_DP_FW089
const SE_ELEVATOR = 1554 // SEQ_SE_DP_ELEBETA2
const SE_DING = 1521 // SEQ_SE_DP_PINPON
const SE_CLUNK = 1562 // SEQ_SE_DP_KI_GASYAN
export const ELEVATOR_LOOP = 31 // images de l'animation des lampes (ev_o01_up / down)

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** Décalages horizontaux (points de la carte) image par image : +a, 0, -a, 0, avec extinction au grand choc. */
export function quakeFrames(strong: boolean): number[] {
  const out: number[] = []
  let amp = strong ? 4 : 2
  for (let n = 0; n < (strong ? 24 : 16); n++) {
    out.push(amp, 0, -amp, 0)
    if (strong) amp -= amp / 8
  }
  return out
}

/** Joue `step(i)` pour i de 0 à `n` - 1 au rythme de la console, tant que la scène vit. */
async function frames(scene: MapScene, n: number, step: (i: number) => void): Promise<void> {
  const start = performance.now()
  for (let i = 0; i < n && scene.sys.isActive(); i = Math.floor((performance.now() - start) / TICK)) {
    step(i)
    await wait(TICK)
  }
}

async function quake(scene: MapScene, strong: boolean): Promise<void> {
  const cam = scene.cameras.main
  const x = cam.x
  const list = quakeFrames(strong)
  void audio.playSe(SE_SHAKE)
  if (strong) void audio.playSe(SE_BLAST)
  await frames(scene, list.length, (i) => cam.setPosition(x + Math.round(list[i] * cam.zoom), cam.y))
  cam.setPosition(x, cam.y)
  if (strong) audio.stopSe()
}

async function shakeObject(scene: MapScene, id: number, times: number, speed: number, dx: number, dz: number): Promise<void> {
  const sprite = scene.spriteOf(id)
  if (!sprite || speed <= 0) return
  const { x, y } = sprite
  const cycle = Math.ceil(360 / speed)
  await frames(scene, times * cycle, (i) => {
    const s = Math.sin((((i % cycle) * speed) / 180) * Math.PI)
    sprite.setPosition(x + dx * s, y + dz * s)
  })
  sprite.setPosition(x, y)
}

// caché une fois sur deux, `delay` + 1 images chaque fois ; visible à la fin
async function flickerObject(scene: MapScene, id: number, times: number, delay: number): Promise<void> {
  const sprite = scene.spriteOf(id)
  if (!sprite) return
  await frames(scene, (times + 1) * (delay + 1), (i) => sprite.setVisible(Math.floor(i / (delay + 1)) % 2 === 0))
  sprite.setVisible(true)
}

async function elevator(loops: number): Promise<void> {
  void audio.playSe(SE_ELEVATOR)
  await wait(ELEVATOR_LOOP * loops * TICK)
  audio.stopSe()
  await wait((await audio.playSe(SE_DING)) * 1000)
}

export const shakesHost: HostPart = (op, args, d) => {
  const n = args.map(Number)
  const scene = d.silent ? null : d.scene()
  switch (op) {
    case 'cycleRoad':
      setDsRoad(n[0] === 1, String(args[1]))
      if (n[0] === 1 && !isCycling()) { // partie reprise sur la piste : la ROM rend le joueur en selle
        setCycling(true, 'ds')
        scene?.refreshPose()
      }
      return 0
    case 'quake': return scene ? quake(scene, n[0] !== 0).then(() => 0) : 0
    case 'shakeObject': return scene ? shakeObject(scene, n[0], n[1], n[2], n[3], n[4]).then(() => 0) : 0
    case 'flickerObject': return scene ? flickerObject(scene, n[0], n[1], n[2]).then(() => 0) : 0
    case 'elevator':
      setBox(2, null)
      return d.silent ? 0 : elevator(n[1]).then(() => 0)
    case 'platform':
      if (d.silent) return 0
      void audio.playSe(n[1])
      return wait(n[0] * TICK).then(() => {
        audio.stopSe()
        void audio.playSe(SE_CLUNK)
        return 0
      })
    case 'floorWindow':
      setBox(2, args[0] === null || d.silent ? null : { title: String(args[0]), line: String(args[1]), amount: 0, left: 32 })
      return 0
    case 'shardWindow':
      setBox(2, args[0] === null || d.silent ? null : { title: '', line: '', amount: 0, rows: args[0] as string[] })
      return 0
  }
  return null
}

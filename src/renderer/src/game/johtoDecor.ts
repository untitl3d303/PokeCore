// Décor de Johto qui change en jeu, posé sur la carte affichée : ascenseur de Mauville, chute d'Irisia coupée, bougies
// et obscurité de Rosalia, tenue Rocket du héros. Les images viennent de la ROM (main : nds/hgss/hgssDecor).
import { JOHTO_CANS, JOHTO_PLATE } from '@shared/sinnohRun/johtoGyms'
import { floorStepBlocked, plateCenter, type JohtoFloors } from '@shared/johtoFloors'
import { JOHTO_DECOR, type DecorPatch, type JohtoDecor } from '@shared/johtoDecor'
import { startJohtoWalls } from './johtoWalls'
import { startJohtoArrows } from './sinnohHost/johtoProps'
import { startJohtoGenerators } from './sinnohHost/johtoKeeps'
import { JOHTO_ROCKET_COSTUME } from '@shared/sinnohRun/johtoPeople'
import type Phaser from 'phaser'
import { startJohtoBlocks, type BlocksMap } from './johtoBlocs'
import { byDoor, startJohtoMecas, type Mecas } from './johtoMecas'

type Sprite = Phaser.GameObjects.Sprite
type Cell = { x: number; y: number }
export interface DecorState { flags: number[]; vars: Record<number, number> }

export interface JohtoStage {
  sprite: (id: number) => Sprite | undefined // 255 = le joueur
  decor?: JohtoDecor
  winch: () => Promise<void>
  mecas?: Mecas
  gate?: (lock: number, open: boolean) => void
}

const stages = new WeakMap<Phaser.Scene, JohtoStage>()
const costumes = new WeakSet<Phaser.Scene>()
export const stageOf = (scene: Phaser.Scene | null): JohtoStage | undefined => (scene ? stages.get(scene) : undefined)
const floorsOf = new WeakMap<Phaser.Scene, { floors: JohtoFloors; state: () => DecorState | null | undefined }>()

/** Mauville : ce pas change-t-il d'étage ? La place du plateau est lue dans la partie au moment du pas. */
export function johtoFloorStops(scene: Phaser.Scene, from: Cell, to: Cell, taken: (at: Cell) => boolean): boolean {
  const here = floorsOf.get(scene)
  return !!here && floorStepBlocked(here.floors, !!here.state()?.vars[JOHTO_PLATE], from, to, taken(plateCenter(here.floors)))
}
/** La tenue Rocket est-elle portée ? (lu par la scène pour choisir la planche du héros) */
export const johtoCostumeOn = (scene: Phaser.Scene): boolean => costumes.has(scene)

/** Image de la ROM ajoutée aux textures de la scène, puis posée quand elle est prête. */
export function romImage(scene: Phaser.Scene, pngBase64: string, ready: (key: string) => void): void {
  const key = `johto-${pngBase64.length}-${pngBase64.slice(-24, -8)}`
  if (scene.textures.exists(key)) return ready(key)
  const image = new Image()
  image.onload = () => {
    if (!scene.sys.isActive()) return
    if (!scene.textures.exists(key)) scene.textures.addImage(key, image)
    ready(key)
  }
  image.src = `data:image/png;base64,${pngBase64}`
}

const patch = (scene: Phaser.Scene, p: DecorPatch, depth: number, ready?: (img: Phaser.GameObjects.Image) => void): void =>
  romImage(scene, p.pngBase64, (key) => {
    const img = scene.add.image(p.x, p.y, key).setOrigin(0, 0).setDepth(depth)
    ready?.(img)
  })

interface Data extends Partial<BlocksMap> {
  johtoDecor?: JohtoDecor
  johtoState?: () => DecorState | null | undefined
  spawn?: { x: number; y: number }
  warps?: { x: number; y: number }[]
  objects?: { localId: number; x: number; y: number }[]
}

export function startJohtoDecor(scene: Phaser.Scene, data: Data, sprite: JohtoStage['sprite'], repose: () => void): void {
  const state = data.johtoState
  floorsOf.delete(scene) // niveaux de la carte d'avant
  if (!state) return
  const decor = data.johtoDecor
  let dry: Phaser.GameObjects.Image | null = null
  startJohtoWalls(scene, decor?.walls, 16) // sans murs : ceux de la carte d'avant sont oubliés
  startJohtoArrows(scene, decor?.props)
  startJohtoGenerators(scene, decor?.props, state)
  if (decor?.park && data.collision) startJohtoBlocks(scene, data as BlocksMap)
  const showDry = (fade: number): Promise<void> => {
    if (!decor?.dry || dry) return Promise.resolve()
    patch(scene, decor.dry, 100.002, (img) => { // au-dessus de la chute, des deux couches
      dry = img
      if (fade) scene.tweens.add({ targets: img.setAlpha(0), alpha: 1, duration: fade })
    })
    return new Promise((done) => setTimeout(done, fade))
  }
  const mecas = decor?.web || decor?.upper ? startJohtoMecas(scene, decor, state, () => sprite(255), byDoor(data.spawn, data.warps ?? []), data.spawn, () => (data.objects ?? []).flatMap((o) => sprite(o.localId) ?? [])) : undefined
  if (decor?.floors) floorsOf.set(scene, { floors: decor.floors, state })
  // Carmin : le sol sans la barrière, posé sur son animation quand elle est ouverte
  const opened: (Phaser.GameObjects.Image | undefined)[] = []
  const wanted: boolean[] = []
  const gate = (lock: number, open: boolean): void => {
    const floor = decor?.gates?.[lock]
    wanted[lock] = open
    opened[lock]?.destroy()
    opened[lock] = undefined
    if (open && floor) patch(scene, floor, 0.00004, (img) => {
      if (wanted[lock] && !opened[lock]) opened[lock] = img
      else img.destroy()
    })
  }
  decor?.gates?.forEach((_, lock) => gate(lock, !!((state()?.vars[JOHTO_CANS] ?? 0) & (0x100 << lock))))
  stages.set(scene, { sprite, decor, winch: () => showDry(1200), mecas, gate })
  if (decor?.lift) patch(scene, decor.lift, 0.00004) // posé sur l'image et la passerelle, sous les personnages
  if ((state()?.vars[JOHTO_DECOR] ?? 0) & 1) void showDry(0)
  if (decor?.dark) darkness(scene, decor.dark, sprite, state)

  // la tenue peut changer pendant un script : surveillée à chaque image
  const costume = (): void => {
    const on = !!state()?.flags.includes(JOHTO_ROCKET_COSTUME)
    if (on === costumes.has(scene)) return
    if (on) costumes.add(scene)
    else costumes.delete(scene)
    repose()
  }
  scene.events.on('update', costume)
  scene.events.once('shutdown', () => scene.events.off('update', costume))
  costume()
}

const DARK = 0.9 // noir de la salle : les passerelles se devinent à peine

// Noir percé de halos : le joueur, les lampes de la salle et les bougies encore allumées.
function darkness(scene: Phaser.Scene, dark: NonNullable<JohtoDecor['dark']>, sprite: JohtoStage['sprite'], state: () => DecorState | null | undefined): void {
  const key = 'johto-dark'
  if (scene.textures.exists(key)) scene.textures.remove(key)
  let image: Phaser.GameObjects.Image | null = null
  let last = ''
  const draw = (): void => {
    const view = scene.cameras.main.worldView
    const [w, h] = [Math.ceil(view.width) + 2, Math.ceil(view.height) + 2]
    if (w < 8 || h < 8) return
    const [x0, y0] = [Math.floor(view.x), Math.floor(view.y)]
    const holes: [number, number, number][] = dark.lights.map(([x, y]) => [x, y, 56])
    const player = sprite(255)
    if (player) holes.push([player.x, player.y - 12, 44])
    for (const c of dark.candles) {
      const s = sprite(c.localId)
      if (s && !state()?.flags.includes(c.flag)) holes.push([s.x, s.y - 10, 40])
    }
    const now = `${x0},${y0},${w},${h},${holes.map((p) => p.map(Math.round).join('.')).join(';')}`
    if (now === last) return
    last = now
    let texture = scene.textures.exists(key) ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture) : null
    if (!texture) texture = scene.textures.createCanvas(key, w, h)
    if (!texture) return
    if (texture.width !== w || texture.height !== h) texture.setSize(w, h)
    const g = texture.context
    g.globalCompositeOperation = 'source-over'
    g.clearRect(0, 0, w, h)
    g.fillStyle = `rgba(4,6,14,${DARK})`
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'destination-out'
    for (const [x, y, r] of holes) {
      const glow = g.createRadialGradient(x - x0, y - y0, r * 0.35, x - x0, y - y0, r)
      glow.addColorStop(0, 'rgba(0,0,0,1)')
      glow.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = glow
      g.fillRect(x - x0 - r, y - y0 - r, 2 * r, 2 * r)
    }
    texture.refresh()
    image ??= scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(150)
    image.setTexture(key).setPosition(x0, y0)
  }
  scene.events.on('prerender', draw)
  scene.events.once('shutdown', () => scene.events.off('prerender', draw))
}

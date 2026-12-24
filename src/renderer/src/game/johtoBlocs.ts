// Parc Safari de Johto : Blocs posés (images, murs) et bouton A pour en poser ou en retirer. État : processus principal.
import { blockAt, DS_PLAIN_GROUND, findBase, footprint, MAX_BLOCKS } from '@shared/johtoBlocks'
import type { JohtoPark } from '@shared/johtoDecor'
import { areaSlot } from '@shared/johtoSafari'
import { spriteDepth } from '@shared/elevation'
import type Phaser from 'phaser'
import { romImage } from './johtoDecor'

/** Ce que la scène prête : ses cases, modifiées sur place (les Blocs deviennent des murs). */
export interface BlocksMap {
  width: number
  height: number
  collision: number[]
  wildAttr?: number[]
  lift?: number[]
  elevations?: number[]
  objects?: { x: number; y: number }[]
}

export interface BlocksUi {
  say: (text: string) => Promise<void>
  ask: (text: string) => Promise<boolean>
  choose: (options: string[]) => Promise<number>
}

interface Park {
  map: BlocksMap
  view: JohtoPark | null
  images: Phaser.GameObjects.Image[]
  under: Map<number, number> // case murée -> ce qu'elle était
}

const parks = new WeakMap<Phaser.Scene, Park>()

async function refresh(scene: Phaser.Scene, park: Park): Promise<void> {
  const view = ((await window.api.safariGet()) as { park?: JohtoPark }).park ?? null
  if (!scene.sys.isActive()) return
  park.view = view
  for (const img of park.images.splice(0)) img.destroy()
  const { map, under } = park
  for (const [at, was] of under) map.collision[at] = was
  under.clear()
  for (const b of view?.blocks ?? []) {
    for (const [x, z] of footprint({ object: b.object, x: b.x, z: b.z }, b)) {
      const at = z * map.width + x
      if (!under.has(at)) under.set(at, map.collision[at])
      map.collision[at] = 1
    }
    const image = view!.images[b.object]
    if (!image) continue
    const at = b.z * map.width + b.x
    const x = 16 * b.x + 8 * b.w - image.ax
    const y = 16 * b.z + 8 * (2 - b.h) - (map.lift?.[at] ?? 0) - image.ay
    romImage(scene, image.pngBase64, (key) => {
      if (park.view !== view) return // déjà redessiné
      park.images.push(scene.add.image(x, y, key).setOrigin(0, 0).setDepth(spriteDepth((b.z + 1) * 16, map.elevations?.[at] || 3)))
    })
  }
}

export function startJohtoBlocks(scene: Phaser.Scene, map: BlocksMap): void {
  const park: Park = { map, view: null, images: [], under: new Map() }
  parks.set(scene, park)
  void refresh(scene, park)
}

const STEP: Record<string, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }

/** A face à la case (x, z) : vrai = les Blocs ont répondu. */
export async function johtoBlocsSign(scene: Phaser.Scene | null, x: number, z: number, facing: string, surfing: boolean, ui: BlocksUi): Promise<boolean> {
  const park = scene ? parks.get(scene) : undefined
  const view = park?.view
  if (!scene || !park || !view) return false
  const { map } = park
  const fill = (text: string, name = ''): string => text.replace('{DS0}', name)

  const there = view.blocks[blockAt(view.blocks.map((b, object) => ({ ...b, object })), view.blocks, x, z)]
  if (there) {
    if (!(await ui.ask(fill(view.texts.remove, there.name)))) return true
    await window.api.storyOp('johtosafariremove', [there.slot, there.index])
    await refresh(scene, park)
    await ui.say(fill(view.texts.removed, there.name))
    return true
  }

  if (!view.objects.length) return false
  const [dx, dz] = STEP[facing]
  const slot = areaSlot(x, z)
  const level = (at: number): number => map.lift?.[at] ?? 0
  const height = level((z - dz) * map.width + x - dx) // hauteur du joueur
  // case libre et plate de la même zone : sol nu, sable ou boue ; en Surf, de l'eau
  const free = (px: number, pz: number): boolean => {
    const at = pz * map.width + px
    if (px < 0 || pz < 0 || px >= 96 || pz >= 64 || areaSlot(px, pz) !== slot || level(at) !== height) return false
    if (map.objects?.some((o) => o.x === px && o.y === pz)) return false
    return surfing ? map.collision[at] === 2 : map.collision[at] === 0 && DS_PLAIN_GROUND.includes((map.wildAttr?.[at] ?? 0) & 0x1ff)
  }
  if (!free(x, z)) return false
  const choices = view.objects.filter((o) => !surfing || o.water)
  if (!choices.length) return false
  if (view.counts[slot] >= MAX_BLOCKS) {
    await ui.say(view.texts.full)
    return true
  }
  if (!(await ui.ask(view.texts.ask))) return true
  const pick = await ui.choose([...choices.map((o) => o.name), view.texts.back])
  const object = choices[pick]
  if (!object) return true
  const base = findBase(x, z, dx, dz, object, free)
  if (!base || !(await window.api.storyOp('johtosafariplace', [slot, object.id, base.x - (slot % 3) * 32, base.z - Math.floor(slot / 3) * 32]))) {
    await ui.say(view.texts.noRoom)
    return true
  }
  await refresh(scene, park)
  await ui.say(fill(view.texts.placed, object.name))
  return true
}

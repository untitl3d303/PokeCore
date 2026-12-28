// Décor net d'une carte DS : pièces redessinées à la taille des pixels de l'écran, posées par-dessus l'image
// habituelle. Celles de la vue (plus une pièce de marge) sont demandées, la plus proche du centre d'abord. Une pièce
// qui manque laisse voir le décor habituel.
import Phaser from 'phaser'
import { SHARP_PIECE, piecesAround, sharpName, sharpOptions, sharpSource, sharpWorkers, type SharpMap, type SharpMotion, type SharpOptions, type SharpSource } from '@shared/sharpDecor'
import { animState } from '@shared/sinnohAnim'
import { decorValues, sharpFrom } from '@shared/decorAuto'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { animClock } from './animClock'
import { ensureDecorAuto, noteDrawn } from './decorAutoRun'
import { getRenderScale } from './gameScale'

// au-dessus des vignettes x1 qui bougent (le net y est transparent là où l'eau bouge), sous tout ce qui est posé au sol
const BASE = 0.000008 // vignettes x1 : 0.000005 ; portes : 0.00002
const TOP = 100.0015 // vignettes x1 des toits : 100.001 ; décor de Johto : 100.002
const OVER = 0.0000002 // objets mobiles nets, juste sur leurs pièces
const RUSH_MS = 600 // à l'arrivée, les pièces déjà prêtes sont posées par paquets
const RUSH = 4
const KEEP = 2 // pièces gardées hors de la vue, en pièces

/** Réglages du moment (choix du joueur) ; null : pas de décor net (« Console », ou échelle 1). */
export const getSharpOptions = (): SharpOptions | null => sharpOptions(sharpFrom(decorValues(getDisplay()), getRenderScale()))

interface Shown {
  sig: string // réglage de l'image posée ; '' : rien à poser
  keys: string[]
  images: Phaser.GameObjects.Image[]
  moving: { images: Phaser.GameObjects.Image[]; steps: SharpMotion['steps']; state: number }[]
}
interface Ready {
  at: string
  sig: string
  x: number
  y: number
  scale: number
  layers: (ImageBitmap | null)[]
  motion: SharpMotion<ImageBitmap>[]
}

// pièces à l'écran, sans la marge
const visible = (scene: Phaser.Scene): number => {
  const v = scene.cameras.main.worldView
  return piecesAround(v.x, v.y, v.width, v.height, { x: v.centerX, y: v.centerY }).length
}

let layers = 0 // les textures sont communes au jeu : un préfixe par carte affichée

export function startSharpDecor(scene: Phaser.Scene, map: SharpMap): void {
  if (!window.api.sinnohSharp) return
  const textures = scene.textures
  const prefix = `sharp-${++layers}-`
  const shown = new Map<string, Shown>() // « x,y » -> pièce posée
  const pending = new Map<string, string>() // « x,y » -> réglage demandé
  const ready: Ready[] = []
  const limit = sharpWorkers(navigator.hardwareConcurrency || 2) + 1
  let wanted: { x: number; y: number }[] = []
  let options: SharpOptions | null = null
  let last = ''
  let serial = 0
  let gone = false
  const born = performance.now()
  ensureDecorAuto() // une fois par lancement : même écran et même carte graphique qu'à la mesure ?
  // réglage changé : relu à la prochaine image
  const unsubscribe = subscribeDisplay(() => (last = ''))

  const drop = (at: string): void => {
    const piece = shown.get(at)
    if (!piece) return
    for (const image of piece.images) image.destroy()
    for (const key of piece.keys) {
      const source = textures.get(key).source[0].source as unknown as ImageBitmap
      textures.remove(key)
      source.close()
    }
    shown.delete(at)
  }
  const discard = (r: Ready): void => [...r.layers, ...r.motion.flatMap((m) => [m.png, m.top])].forEach((b) => b?.close())

  const ask = (): void => {
    if (!options) return
    const sig = sharpName(options)
    for (const { x, y } of wanted) {
      if (pending.size >= limit) return
      const at = `${x},${y}`
      if (pending.has(at) || shown.get(at)?.sig === sig || ready.some((r) => r.at === at && r.sig === sig)) continue
      const source = sharpSource(map, x, y)
      if (!source) continue
      pending.set(at, sig)
      void load(at, sig, x, y, source, options)
    }
  }

  const load = async (at: string, sig: string, x: number, y: number, source: SharpSource, o: SharpOptions): Promise<void> => {
    let bitmaps: (ImageBitmap | null)[] = [null, null]
    let motion: SharpMotion<ImageBitmap>[] = []
    const decode = (b: Uint8Array): Promise<ImageBitmap> => createImageBitmap(new Blob([b as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'premultiply' })
    const maybe = async (b: Uint8Array | null): Promise<ImageBitmap | null> => (b ? decode(b) : null)
    try {
      const piece = await window.api.sinnohSharp(source.group, source.index, { tx: source.tx, ty: source.ty }, o)
      if (piece && !gone) {
        if (piece.ms) noteDrawn(piece.ms, sig, getSharpOptions, () => visible(scene))
        bitmaps = await Promise.all([piece.png, piece.top].map(maybe))
        motion = await Promise.all(piece.motion.map(async (m) => ({ ...m, png: await decode(m.png), top: await maybe(m.top) })))
      }
    } catch (e) {
      console.error('décor net', at, e)
    }
    pending.delete(at)
    const r = { at, sig, x, y, scale: o.scale, layers: bitmaps, motion }
    if (gone) return discard(r)
    ready.push(r)
  }

  // une texture par image affichée au plus
  const place = (): void => {
    const r = ready.shift()
    if (!r) return
    if (!options || r.sig !== sharpName(options)) discard(r) // réglage changé entre-temps
    else {
      drop(r.at)
      const piece: Shown = { sig: r.sig, keys: [], images: [], moving: [] }
      const put = (bitmap: ImageBitmap, x: number, y: number, depth: number): { key: string; image: Phaser.GameObjects.Image } => {
        const key = `${prefix}${++serial}`
        textures.addImage(key, bitmap as unknown as HTMLImageElement)
        piece.keys.push(key)
        const image = scene.add.image(x, y, key).setOrigin(0, 0).setScale(1 / r.scale).setDepth(depth)
        piece.images.push(image)
        return { key, image }
      }
      r.layers.forEach((bitmap, i) => bitmap && put(bitmap, r.x * 16, r.y * 16, i ? TOP : BASE))
      for (const m of r.motion) {
        const state = animState(m.steps, animClock())
        const images = [m.png, m.top].flatMap((bitmap, i) => {
          if (!bitmap) return []
          const { key, image } = put(bitmap, r.x * 16 + m.x, r.y * 16 + m.y, (i ? TOP : BASE) + OVER)
          const [fw, fh] = [m.w * r.scale, m.h * r.scale]
          const texture = textures.get(key)
          const count = (bitmap.width / fw) * (bitmap.height / fh)
          for (let s = 0; s < count; s++) texture.add(s, 0, (s % m.cols) * fw, Math.floor(s / m.cols) * fh, fw, fh)
          return [image.setFrame(state)]
        })
        piece.moving.push({ images, steps: m.steps, state })
      }
      shown.set(r.at, piece) // rien à poser : noté aussi, pour ne pas redemander
    }
    ask()
  }

  const tick = (): void => {
    const view = scene.cameras.main.worldView
    if (view.width === 0) return
    const piece = (v: number): number => Math.floor(v / SHARP_PIECE)
    const now = `${piece(view.x)},${piece(view.y)},${piece(view.right)},${piece(view.bottom)},${getRenderScale()}`
    if (now !== last) {
      last = now
      options = getSharpOptions() // les images déjà posées restent jusqu'à leur remplacement
      const m = SHARP_PIECE
      wanted = piecesAround(view.x - m, view.y - m, view.width + 2 * m, view.height + 2 * m, { x: view.centerX, y: view.centerY }).map((p) => ({ x: p.tx, y: p.ty }))
      const far = KEEP * m
      for (const at of [...shown.keys()]) {
        const [x, y] = at.split(',').map((v) => Number(v) * 16)
        if (!options || x + m <= view.x - far || x >= view.right + far || y + m <= view.y - far || y >= view.bottom + far) drop(at)
      }
      ask()
    }
    for (let n = performance.now() - born < RUSH_MS ? RUSH : 1; n > 0; n--) place()
    // Phaser a déjà trié cette image : sans nouveau tri, les pièces posées ici passeraient une fois devant tout (voile de
    // nuit et personnages compris) : carrés clairs à chaque changement de carte
    scene.children.depthSort()
    const ms = animClock()
    for (const piece of shown.values())
      for (const m of piece.moving) {
        const s = animState(m.steps, ms)
        if (s === m.state) continue
        m.state = s
        for (const image of m.images) image.setFrame(s)
      }
  }

  const off = (): void => {
    if (gone) return
    gone = true
    unsubscribe()
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, tick)
    for (const at of [...shown.keys()]) drop(at)
    for (const r of ready.splice(0)) discard(r)
  }
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, tick)
  // une carte retirée n'émet que DESTROY, une scène relancée que SHUTDOWN
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off)
  scene.events.once(Phaser.Scenes.Events.DESTROY, off)
}

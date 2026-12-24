// Décor net d'une carte DS : pièces redessinées à la taille des pixels de l'écran, posées par-dessus l'image
// habituelle. Celles de la vue (plus une pièce de marge) sont demandées, la plus proche du centre d'abord. Une pièce
// qui manque laisse voir le décor habituel.
import Phaser from 'phaser'
import { DEFAULT_SHARP, SHARP_PIECE, piecesAround, sharpName, sharpOptions, sharpSource, sharpWorkers, type SharpMap, type SharpOptions, type SharpSource } from '@shared/sharpDecor'
import { getRenderScale } from './gameScale'

const BASE = 0.000002 // sur la carte et les voisines, sous tout ce qui est posé au sol
const TOP = 100.0005 // sur les toits, sous leurs vignettes animées
const KEEP = 2 // pièces gardées hors de la vue, en pièces

/** Réglages du moment ; null : pas de décor net (échelle 1). Le réglage du joueur viendra ici. */
export const getSharpOptions = (): SharpOptions | null => sharpOptions({ ...DEFAULT_SHARP, scale: getRenderScale() })

interface Shown {
  sig: string // réglage de l'image posée ; '' : rien à poser
  keys: string[]
  images: Phaser.GameObjects.Image[]
}
interface Ready {
  at: string
  sig: string
  x: number
  y: number
  scale: number
  layers: (ImageBitmap | null)[]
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
  const discard = (r: Ready): void => r.layers.forEach((b) => b?.close())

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
    try {
      const piece = await window.api.sinnohSharp(source.group, source.index, { tx: source.tx, ty: source.ty }, o)
      if (piece && !gone) bitmaps = await Promise.all([piece.png, piece.top].map((b) => (b ? createImageBitmap(new Blob([b as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'premultiply' }) : null)))
    } catch (e) {
      console.error('décor net', at, e)
    }
    pending.delete(at)
    const r = { at, sig, x, y, scale: o.scale, layers: bitmaps }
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
      const piece: Shown = { sig: r.sig, keys: [], images: [] }
      r.layers.forEach((bitmap, i) => {
        if (!bitmap) return
        const key = `${prefix}${++serial}`
        textures.addImage(key, bitmap as unknown as HTMLImageElement)
        piece.keys.push(key)
        piece.images.push(scene.add.image(r.x * 16, r.y * 16, key).setOrigin(0, 0).setScale(1 / r.scale).setDepth(i ? TOP : BASE))
      })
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
    place()
  }

  const off = (): void => {
    if (gone) return
    gone = true
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, tick)
    for (const at of [...shown.keys()]) drop(at)
    for (const r of ready.splice(0)) discard(r)
  }
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, tick)
  // une carte retirée n'émet que DESTROY, une scène relancée que SHUTDOWN
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off)
  scene.events.once(Phaser.Scenes.Events.DESTROY, off)
}

// Vue en 3D d'Unys : ce que la scène Phaser pose sur la carte (héros, habitants, amis et leur nom, créature qui suit, herbe,
// bulles, objets) recopié en panneaux. La scène garde ses positions et sa logique ; ici, on retrouve pour chaque image le
// point du sol où elle est posée et de combien elle s'en élève.
import { unysLook } from '@shared/unysLooks'
import { RAFT_STAMP } from './unysFieldMech'
import type Phaser from 'phaser'
import { heightOfLift } from '@shared/ds3d/fieldGround'
import { newPanel, PIXEL, type Panel } from '@shared/ds3d/fieldPanels'
import { cameraQuarter, frameDir, turnedFrame } from '@shared/ds3d/fieldTurn'
import type { UnysField } from './unysField'
import { UnysFieldFx } from './unysFieldFx'

const RAFT_TEXTURE = `spr-${unysLook(60002)}` // comme RAFT_LOOK (nds/gen5/unysRafts)
const MODEL_LOOKS = [8192, 8202] // habitants faits d'un modèle (table des personnages)
const TILE = 16
const OVER = 101 // rang ajouté à ce qui passe sur un pont (shared/elevation)
const SCREEN = 190 // à partir d'ici : effets posés sur l'écran, laissés à Phaser
const LABELS = 40 // bulles et noms : au-dessus de tout
const FLAT = 1.5 // écart d'arrondi des hauteurs à plat
const FAR = 200 // rang sans rapport avec la place (effets « toujours devant ») : accroché comme un nom
const EMPTY = 1 // ligne vide sous les pieds, dans les images d'origine

type Shown = Phaser.GameObjects.GameObject & {
  x: number; y: number; depth: number; alpha: number; visible: boolean; originX: number; originY: number; scaleX: number; scaleY: number
  width: number; height: number; scrollFactorX: number; flipX: boolean; tintTopLeft?: number; text?: string; mask?: unknown
  frame?: Phaser.Textures.Frame; isCropped?: boolean; _crop?: { x: number; y: number; width: number; height: number }
}
export interface FieldFocus {
  sprite: { x: number; y: number }
  hop: number // hauteur du saut en cours, comprise dans la position du héros
  pan: { x: number; y: number }
  liftAt: (x: number, y: number, over: boolean) => number // remontée à plat sous des pieds, en pixels
  hero?: unknown
  shown?: readonly number[] // lieux à rails : sens de la carte -> sens à montrer pour le héros (unysFieldKeys)
}

interface Picture {
  rank: number
  text: string | undefined
  used: number
}

/** Le décor à plat (images posées par leur coin) et ce que la 3D ne montre pas ; le reste devient un panneau. */
function kindOf(o: Shown): 'keep' | 'hide' | 'panel' {
  if (o.scrollFactorX === 0 || o.depth >= SCREEN || o.getData('weather')) return 'keep'
  if (o.type !== 'Sprite' && o.type !== 'Image' && o.type !== 'Text') return 'hide'
  if ((o.originX === 0 && o.originY === 0 && o.getData('feet') === undefined) || o.mask) return 'hide'
  return 'panel'
}

export class UnysFieldPanels {
  private pictures = new Map<object, Picture>()
  private freeRanks: number[] = []
  private ranks = 0
  private clock = 0
  private quarter = 0
  private focus: FieldFocus | null = null
  private list: Shown[] = []
  private labels: Shown[] = []
  private panel: Panel = newPanel()
  private spot = new Float64Array(3)

  readonly fx: UnysFieldFx
  private fake = { type: 'Image', text: undefined, frame: { source: { image: null } } } as unknown as Shown

  constructor(private field: UnysField) {
    this.fx = new UnysFieldFx(field, (source) => {
      ;(this.fake.frame as unknown as { source: object }).source = source
      return this.picture(this.fake)
    })
  }

  /** Rang de l'image sur la carte graphique, envoyée la première fois ou quand un texte change. */
  private picture(o: Shown): number {
    const source = o.frame!.source
    let p = this.pictures.get(source)
    if (!p) {
      const image = source.image as unknown
      if (!(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement) || !image.width) return -1
      p = { rank: this.freeRanks.pop() ?? this.ranks++, text: o.text, used: 0 }
      this.pictures.set(source, p)
      this.field.gl.setImage(p.rank, image, o.type === 'Text')
    } else if (p.text !== o.text) {
      p.text = o.text
      this.field.gl.setImage(p.rank, source.image as HTMLCanvasElement, true)
    }
    p.used = this.clock
    return p.rank
  }

  /** Oublie les images qui n'ont pas servi depuis `frames` images. */
  sweep(frames: number): void {
    for (const [source, p] of this.pictures)
      if (this.clock - p.used > frames) {
        this.field.gl.dropImage(p.rank)
        this.freeRanks.push(p.rank)
        this.pictures.delete(source)
      }
  }

  /** Nombre d'images d'une planche de personnage (face, dos, côté), à tourner avec la caméra ; 0 : image à garder. */
  private sheetFrames(o: Shown): number {
    if (o.type !== 'Sprite' || (!this.quarter && !this.focus!.shown)) return 0
    const t = (o as unknown as Phaser.GameObjects.Sprite).texture
    const n = t.frameTotal - 1 // __BASE compris
    return n >= 7 && /^(spr-|avatar)/.test(t.key) ? n : 0
  }

  /** Une image de la scène : cache à Phaser ce que la 3D montre, et remplit les panneaux. */
  fill(children: Phaser.GameObjects.GameObject[], camera: number, focus: FieldFocus): void {
    this.clock++
    this.fx.ms = this.ms
    this.wanted = 0
    this.focus = focus
    const { front } = this.field.frame
    this.quarter = cameraQuarter(front[0], front[2], this.quarter)
    this.list.length = this.labels.length = 0
    for (const child of children) {
      const o = child as Shown
      const kind = kindOf(o)
      if (kind === 'keep') continue
      o.cameraFilter |= camera
      if (kind === 'hide' || !o.visible || o.alpha <= 0 || !o.frame || !o.height) continue
      if (o.type === 'Text' || (o.depth >= LABELS && o.depth < OVER)) this.labels.push(o)
      else if (o.getData('lift') === undefined && o.getData('feet') === undefined && o.depth < OVER - 0.5 && o.depth * 1000 - bottomOf(o) > FAR) this.labels.push(o)
      else this.list.push(o)
    }
    this.list.sort((a, b) => a.depth - b.depth)
    const gone = this.field.mech?.hidden ? focus.hero : null
    for (const o of this.list) if (o !== gone && !this.model(o)) this.stand(o, focus)
    this.fx.draw()
    for (const o of this.labels) this.hang(o, focus)
  }

  private stand(o: Shown, focus: FieldFocus): void {
    const spot = o.getData('feet') as number | undefined // tache : sa case dit son rang, quelle que soit sa profondeur
    const over = spot === undefined && o.depth > OVER - 0.5
    const row = spot ?? (over ? o.depth - OVER : o.depth) * 1000
    const own = o.getData('lift') as number | undefined
    const hop = o === (focus.sprite as unknown) ? focus.hop : 0
    let feet = (own === undefined ? row : o.y) + hop
    const lift = own ?? focus.liftAt(o.x, feet, over)
    let rank = row + hop
    let up = feet - lift - bottomOf(o)
    if (own === undefined) {
      if (Math.abs(up) < FLAT) up = 0
      else if (up < 0) {
        // dessiné plus bas que son rang : posé plus au sud, sur le sol
        feet -= up
        up = 0
        rank = Math.max(rank, feet)
      }
    }
    this.place(o, o.x, feet, lift, up, rank, false)
  }

  /** Nom ou bulle : accroché au personnage juste en dessous. */
  private hang(o: Shown, focus: FieldFocus): void {
    const low = bottomOf(o)
    let best: Shown | null = null
    let far = 48
    for (const s of this.list) {
      const gap = s.y - ((s.getData('lift') as number) || 0) - low
      const d = Math.abs(s.x - o.x) * 2 + Math.abs(gap - TILE * 1.4)
      if (Math.abs(s.x - o.x) > TILE || gap < -4 || d >= far) continue
      far = d
      best = s
    }
    const lift = best ? (best.getData('lift') as number) || 0 : focus.liftAt(o.x, low + TILE, false)
    const feet = best ? best.y : low + TILE + lift
    this.place(o, o.x, feet, lift, feet - lift - low, feet, true)
  }

  /** Ce qui est un modèle en 3D au lieu de son image : le nénuphar porté (une case plus au sud), les habitants modèles. */
  private model(o: Shown): boolean {
    const zone = this.field.zone
    const key = (o as unknown as Phaser.GameObjects.Sprite).texture?.key
    if (!zone || !key) return false
    const raft = key === RAFT_TEXTURE
    const code = raft ? RAFT_STAMP : Number(key.slice(4)) - unysLook(0)
    if (!raft && !(code >= MODEL_LOOKS[0] && code <= MODEL_LOOKS[1] && key.startsWith('spr-'))) return false
    const mech = this.field.mech
    const x = zone.origin[0] + o.x
    const z = zone.origin[1] + o.y + (raft ? TILE / 2 : -TILE / 2)
    mech.stamp(code, x, this.field.ground(x, z, heightOfLift((o.getData('lift') as number) || 0)), z)
    if (!mech.has(code)) this.wanted = code
    return raft || mech.has(code) // en attendant le modèle : son image
  }
  /** Heure de l'image (effets des cases) ; réglée par les images d'essai. */
  ms = 0
  /** Modèle vu à l'écran et pas encore reçu, ou 0. */
  wanted = 0

  private place(o: Shown, x: number, feet: number, lift: number, up: number, row: number, over: boolean): void {
    const rank = this.picture(o)
    const zone = this.field.zone
    if (rank < 0 || !zone) return
    const p = this.panel
    let f = o.frame!
    let flip = o.flipX
    const sheet = this.sheetFrames(o)
    if (sheet) {
      const index = Number(f.name)
      const world = frameDir(sheet, index, flip)
      const hero = o === (this.focus!.hero as unknown)
      let dir = hero ? (this.focus!.shown?.[world] ?? -1) : -1
      if (dir < 0) dir = (world - this.quarter + 4) & 3
      if (dir !== world) {
        f = (o as unknown as Phaser.GameObjects.Sprite).texture.get(turnedFrame(sheet, index, dir))
        flip = dir === 1
      }
    }
    const crop = o.isCropped ? o._crop : undefined
    // sur la carte à plat les pieds sont au bas de la case ; dans le jeu, en son milieu
    p.x = zone.origin[0] + x
    p.z = zone.origin[1] + feet - TILE / 2
    p.y = this.field.ground(p.x, p.z, heightOfLift(lift))
    p.row = zone.origin[1] + row - TILE / 2
    const mech = this.field.mech
    if (mech?.held && o === (this.focus!.hero as unknown)) {
      p.x = mech.hero[0]
      p.y = mech.hero[1]
      p.z = p.row = mech.hero[2]
    } else if (mech?.rider(p.x, p.z, this.spot)) {
      p.x = this.spot[0]
      p.y = this.spot[1]
      p.z = p.row = this.spot[2]
    }
    const w = o.width * Math.abs(o.scaleX) * PIXEL
    const h = o.height * Math.abs(o.scaleY) * PIXEL
    p.left = -o.originX * w
    p.right = p.left + w
    p.bottom = (up + EMPTY) * PIXEL
    p.top = p.bottom + h
    const { width: sw, height: sh } = f.source
    p.u0 = f.cutX / sw
    p.u1 = (f.cutX + f.cutWidth) / sw
    p.v0 = f.cutY / sh
    p.v1 = (f.cutY + f.cutHeight) / sh
    if (crop) {
      p.v0 = (f.cutY + crop.y) / sh
      p.v1 = (f.cutY + crop.y + crop.height) / sh
      p.top = p.bottom + h * (1 - crop.y / o.height)
      p.bottom = p.top - (h * crop.height) / o.height
    }
    if (flip) [p.u0, p.u1] = [p.u1, p.u0]
    const tint = o.tintTopLeft ?? 0xffffff
    p.r = ((tint >> 16) & 255) / 255
    p.g = ((tint >> 8) & 255) / 255
    p.b = (tint & 255) / 255
    p.a = o.alpha
    p.texture = rank
    p.over = over
    this.field.panels.add(this.field.frame, p)
    // personnages seulement (planche de marche) : reflet, herbe, feuilles
    const tex = (o as unknown as Phaser.GameObjects.Sprite).texture
    if (!over && tex && tex.frameTotal >= 8 && /^(spr-|avatar)/.test(tex.key)) this.fx.actor(o, p, frameDir(tex.frameTotal - 1, Number(o.frame!.name), o.flipX))
  }
}

/** Bas de l'image, en pixels de la carte à plat. */
const bottomOf = (o: Shown): number => o.y + (1 - o.originY) * o.height * Math.abs(o.scaleY)

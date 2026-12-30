import Phaser from 'phaser'
import { getPlayRegion } from './neighbors'
import type { Direction } from '@shared/maps'
import type { MoveAct } from '@shared/movement'
import { petAllowed } from '@shared/johtoFollower'
import { effectiveFollow, followPose, followSkin, followWantsSheet, type FollowChoice, type FollowKind } from '@shared/followSkin'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { iconKey, loadIcon } from './followerIcon'
import { faceBack, loadPet, petReact, playPetActs, PET_POSE_MS, type PetSkin, type ShowEmote } from './johtoFollower'
import { TOP_LAYER_DEPTH } from '@shared/elevation'
import { behind, followerIndex, followStep, stepDir } from '@shared/follower'
import { isPaused } from './controls'
import { isDialogOpen } from './dialogBus'
import { raise } from './liftSprite'

const TILE = 16
const KEY = 'pokecoop.follower.off'
const FRAME_IDLE_MS = 400 // les 2 images de l'icône alternent (petit balancement)
const FRAME_WALK_MS = 140

// ---- qui suit : 1er monstre debout de l'équipe, sauf s'il est rangé (clic droit dans Équipe) ----
let off = ((): boolean => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
})()
let dex: number | null = null
let index = -1
let form = 0 // lettre de Zarbi
let uid: string | null = null // quel monstre (dessin de terrain : sexe, forme et chromatique comptent)
let female = false
let shiny = false
const johto = (): boolean => getPlayRegion() === 'johto'
const subs = new Set<() => void>()
const notify = (): void => subs.forEach((f) => f())
const followChoice = (): FollowChoice => effectiveFollow(getDisplay().follow, JOHTO_PLAYABLE)

export const followerOff = (): boolean => off
export const followerSlot = (): number => index // place dans l'équipe du monstre qui suit (ou suivrait), -1 = aucun
export const followerDex = (): number | null => (off ? null : dex)
export const followerForm = (): number | undefined => (off ? undefined : form || undefined)
// ce que les amis doivent savoir en plus de l'espèce, pour le même dessin
export const followerTraits = (): { petFemale?: boolean; petShiny?: boolean } => (off ? {} : { ...(female ? { petFemale: true } : {}), ...(shiny ? { petShiny: true } : {}) })
// clé d'image : numéro + 1000 x forme
export const picKey = (num: number, f = 0): number => num + 1000 * f
const myPic = (): number | null => (off || dex === null ? null : picKey(dex, form))

export function setFollowerOff(v: boolean): void {
  off = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // stockage bloqué : le choix vaut pour cette partie seulement
  }
  notify()
}

export function onFollowerChange(f: () => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

// Relit l'équipe (arrivée sur une carte, fin de combat, écran Équipe fermé...).
export async function refreshFollower(): Promise<void> {
  try {
    const team = await window.api.getTeam()
    index = followerIndex(team, false)
    const d = index >= 0 ? team[index].dex : null
    const id = d !== null ? team[index].uid : null
    const f = index >= 0 ? (team[index].form ?? 0) : 0
    if (d === dex && id === uid && f === form) return
    dex = d
    form = f
    uid = id
    female = index >= 0 && team[index].gender === 'F'
    shiny = index >= 0 && !!team[index].shiny
  } catch {
    return
  }
  notify()
}

interface Walk {
  x0: number
  y0: number
  x1: number
  y1: number
  dur: number
  t: number
  jump: boolean
}

// Le monstre qui suit le joueur : prend la case que le joueur quitte, à la même vitesse. Pas de collision.
export class Follower {
  view?: (dir: Direction, x: number, y: number) => Direction // direction à dessiner (Monde Distorsion)
  private sprite: Phaser.GameObjects.Sprite | null = null
  x: number
  y: number
  hidden: boolean // posé sous le joueur : apparaît au premier pas
  private walk: Walk | null = null
  private flip = false
  private animMs = 0
  private gap = 0
  private busy = false
  private dead = false
  private off: () => void
  private offDisplay: () => void
  private choice: FollowChoice = 'game'
  private kind: FollowKind = 'icon' // dessin affiché
  private request = 0 // seul le dernier dessin demandé est posé
  // Dessin de terrain (toujours à Johto, ailleurs au choix), lieu, sens, et arrêt demandé par un script
  private pet: PetSkin | null = null
  private loading: Promise<void> = Promise.resolve()
  area?: number
  dir: Direction
  held = false

  constructor(
    private scene: Phaser.Scene,
    private player: Phaser.GameObjects.Sprite,
    x: number,
    y: number,
    facing: Direction,
    seamless: boolean, // arrivée par un bord de carte : déjà derrière le joueur
    private canShow: () => boolean, // pas en Surf, ni à vélo, joueur visible...
    private dexOf: () => number | null = myPic, // ami en coop : son compagnon reçu par le réseau
    private local = true, // le mien : suit l'équipe et le choix Ranger / Faire sortir
    private traitsOf: () => { female?: boolean; shiny?: boolean } = () => ({}) // ami en coop : sexe et chromatique
  ) {
    const b = seamless ? behind(x, y, facing) : { x, y }
    this.x = b.x
    this.y = b.y
    this.hidden = !seamless
    if (facing === 'right') this.flip = true
    this.dir = facing
    this.off = local ? onFollowerChange(() => this.applyDex()) : () => {}
    // réglage « Suivi » changé : redessiné aussitôt, le mien comme ceux des amis
    this.offDisplay = subscribeDisplay(() => {
      if (followChoice() !== this.choice) this.applyDex()
    })
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy())
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy())
    this.applyDex()
    if (local) void refreshFollower()
  }

  get image(): Phaser.GameObjects.Sprite | null {
    return this.sprite
  }

  // Espèce qui suit (ou réglage) changée : nouveau dessin, l'ancien reste affiché jusqu'à ce qu'il soit prêt.
  applyDex(): void {
    const request = ++this.request
    this.choice = followChoice()
    const d = this.dexOf()
    if (d === null) {
      this.sprite?.destroy()
      this.sprite = null
      this.pet = null
      return
    }
    this.loading = this.dress(d, request)
  }

  private async dress(d: number, request: number): Promise<void> {
    const stale = (): boolean => request !== this.request || this.dead || !this.scene.sys?.isActive() || this.dexOf() !== d
    const choice = this.choice
    let pet: PetSkin | null = null
    if (followWantsSheet(choice, johto())) {
      // ami en coop : espèce, sexe et chromatique (et sa lettre quand le dessin vient d'un autre jeu)
      const form = choice === 'hgss' && d >= 1000 ? { form: Math.floor(d / 1000) } : {}
      pet = await loadPet(this.scene, this.local && uid ? { uid } : { dex: d % 1000, ...form, ...this.traitsOf() })
      if (stale()) return
      // gardé dans le journal : le joueur voit l'icône alors qu'il a choisi HeartGold
      if (!pet && choice === 'hgss') console.warn(`Suivi : pas de dessin HeartGold pour ${d} (${getPlayRegion()}), icône à la place`)
    }
    const kind = followSkin(choice, johto(), !!pet)
    let key = pet?.key
    let gap = 0 // planche de terrain coupée sous les pieds
    if (kind === 'icon') {
      const gba = choice === 'icon' // icônes de la ROM GBA dans tous les jeux
      const found = await loadIcon(this.scene, d, gba)
      if (found === null || stale()) return
      key = iconKey(d, gba)
      gap = found
    }
    if (!key || !this.scene.textures.exists(key)) return
    this.pet = pet
    this.kind = kind
    if (this.walk) {
      this.walk.y0 += gap - this.gap
      this.walk.y1 += gap - this.gap
    }
    this.gap = gap
    if (!this.sprite) this.sprite = this.scene.add.sprite(0, 0, key, 0).setOrigin(0.5, 1)
    else this.sprite.setTexture(key, 0)
    this.pose(this.sprite, 0, 1)
    this.place()
  }

  // Image du moment. Hors Johto l'icône garde son côté (seuls les pas le changent) ; à Johto les scripts la tournent.
  private pose(s: Phaser.GameObjects.Sprite, ms: number, poseMs: number): void {
    const faced = this.kind === 'pet' || johto() ? this.dir : this.flip ? 'right' : 'left'
    const dir = this.kind === 'pet' && this.view ? this.view(faced, this.x, this.y) : faced
    const p = followPose(this.kind, dir, ms, poseMs, this.flip)
    if (this.kind === 'icon') this.flip = p.flip
    s.setFrame(p.frame)
    s.setFlipX(p.flip)
  }

  // Le joueur commence un pas de (px, py) vers (nx, ny), en `dur` ms (saut de corniche : 2 cases, en arc).
  step(px: number, py: number, nx: number, ny: number, dur: number, jump: boolean): void {
    const t = jump ? { x: nx - Math.sign(nx - px), y: ny - Math.sign(ny - py) } : { x: px, y: py }
    const plan = followStep(this.x, this.y, t.x, t.y, jump ? 2 : 1)
    this.held = false
    this.dir = plan.dir ?? stepDir(px, py, nx, ny) ?? stepDir(t.x, t.y, nx, ny) ?? this.dir
    if (plan.dir === 'left') this.flip = false
    else if (plan.dir === 'right') this.flip = true
    if (!plan.walk) {
      // au départ (sous le joueur) ou trop loin : il apparaît sur la case quittée
      this.x = plan.x
      this.y = plan.y
      this.walk = null
      this.hidden = false
      this.place()
      return
    }
    const s = this.sprite
    const from = this.feet(this.x, this.y)
    this.x = plan.x
    this.y = plan.y
    this.hidden = false
    const to = this.feet(this.x, this.y)
    this.walk = { x0: s?.x ?? from.x, y0: s ? s.y : from.y, x1: to.x, y1: to.y, dur, t: 0, jump }
  }

  // Joueur déplacé sans pas (script, téléportation) : le compagnon attend caché sous lui.
  snapUnder(px: number, py: number, force = false): void {
    if (!force && (this.held || this.walk || Math.abs(this.x - px) + Math.abs(this.y - py) <= 1)) return
    this.walk = null
    this.x = px
    this.y = py
    this.hidden = true
    this.place()
  }

  update(delta: number): void {
    // menu, combat ou dialogue fermé : l'équipe a pu changer (KO, soin, évolution, ordre)
    if (this.local) {
      const busy = isPaused() || isDialogOpen()
      if (this.busy && !busy) void refreshFollower()
      this.busy = busy
    }
    const s = this.sprite
    if (!s) return
    const w = this.walk
    if (w) {
      w.t += delta
      const p = Math.min(1, w.t / w.dur)
      s.x = w.x0 + (w.x1 - w.x0) * p
      s.y = w.y0 + (w.y1 - w.y0) * p - (w.jump ? Math.sin(Math.PI * p) * 8 : 0)
      if (p >= 1) this.walk = null
    }
    this.animMs += delta
    // le dessin de terrain piétine toujours au même rythme (HeartGold ne l'accélère pas quand on court)
    const poseMs = this.kind === 'pet' ? PET_POSE_MS : w ? FRAME_WALK_MS : FRAME_IDLE_MS
    this.pose(s, this.animMs, poseMs)
    // derrière le joueur s'il est sur la même ligne (juste sous lui à l'apparition), du même côté de la couche haute (pont)
    s.setDepth(s.y / 1000 - 0.0001 + (this.player.depth > TOP_LAYER_DEPTH ? TOP_LAYER_DEPTH + 1 : 0))
    // jamais le carré « texture absente » de Phaser
    s.setVisible(!this.hidden && this.player.visible && this.canShow() && s.texture.key !== '__MISSING' && (!this.pet || petAllowed(this.area, this.pet)))
  }

  /** Johto : les scripts peuvent la déplacer (dessin de terrain lu dans la ROM). */
  get native(): boolean {
    return johto() && !!this.pet && !!this.sprite
  }

  /** Johto : les gestes des scripts sont pour elle. */
  get scripted(): boolean {
    return johto()
  }

  // Équipe relue et dessin prêt : un monstre reçu pendant la scène peut tout de suite sortir de sa Ball.
  private async ready(): Promise<boolean> {
    if (!this.native) {
      if (this.local) await refreshFollower()
      await this.loading
    }
    return !this.dead && this.native
  }

  // Présente ici : ni rangée, ni à vélo, ni sur l'eau, ni dans un lieu interdit.
  async out(): Promise<boolean> {
    return (await this.ready()) && this.canShow() && petAllowed(this.area, this.pet!)
  }

  // Absente : le geste est sauté (ni bulle en l'air ni attente).
  async act(acts: MoveAct[], playerFacing: () => Direction, emote: ShowEmote): Promise<void> {
    if (!(await this.out()) || !this.sprite) return
    this.walk = null
    this.place()
    const at = (): { x: number; y: number } => ({ x: Math.round((this.player.x - TILE / 2) / TILE), y: Math.round(this.player.y / TILE) - 1 })
    await playPetActs(this.scene, this, this.sprite, playerFacing, acts, emote, (side) => {
      const p = at()
      const b = side ? behind(p.x, p.y, faceBack(side)) : p
      this.x = b.x
      this.y = b.y
      this.hidden = !side
      this.place()
    })
  }

  /** A sur sa case : elle se retourne et réagit ; null si elle n'est pas là. */
  talk(x: number, y: number, facing: Direction): ((emote: ShowEmote) => Promise<void>) | null {
    const s = this.sprite
    const pet = this.pet
    if (!johto() || !this.local || !uid || !pet || !s?.visible || this.walk || this.x !== x || this.y !== y) return null
    const id = uid
    this.dir = faceBack(facing)
    this.pose(s, 0, PET_POSE_MS)
    return (emote) => petReact(id, pet.dex, s, emote)
  }

  private feet(x: number, y: number): { x: number; y: number } {
    return { x: x * TILE + TILE / 2, y: y * TILE + TILE + this.gap - 1 }
  }

  private place(): void {
    if (!this.sprite || this.walk) return
    const f = this.feet(this.x, this.y)
    this.sprite.setPosition(f.x, f.y)
  }

  // Relief : affiché plus haut, d'après son sol (mêmes repères de pieds que le joueur).
  applyLift(at: (from: { x: number; y: number }, to: { x: number; y: number }, p: number) => number): void {
    const s = this.sprite
    if (!s) return
    const g = this.gap - 1
    const w = this.walk
    const from = w ? { x: w.x0, y: w.y0 - g } : { x: s.x, y: s.y - g }
    raise(s, at(from, w ? { x: w.x1, y: w.y1 - g } : from, w ? w.t / w.dur : 0))
  }

  // Image affichée et ses pieds au sol (effets de terrain) ; null = rangé ou caché.
  ground(): { sprite: Phaser.GameObjects.Sprite; x: number; y: number } | null {
    const s = this.sprite
    return s?.visible ? { sprite: s, x: s.x, y: s.y - this.gap + 1 } : null
  }

  destroy(): void {
    this.dead = true
    this.off()
    this.offDisplay()
    this.sprite?.destroy()
    this.sprite = null
  }
}

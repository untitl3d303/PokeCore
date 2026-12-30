import Phaser from 'phaser'
import { frameFor } from '@shared/npcMove'
import { gaitOf, GBA_FRAME_MS, poseFrame, stepMs, stepPose } from '@shared/gait'
import type { PlayerState } from '@shared/coop/presence'
import { ghostSheet, planGhost } from '@shared/coop/ghostPose'
import { ensureAvatarTexture, friendSkin } from './avatarTexture'
import { assignNameColors } from '@shared/coop/nameColor'
import { getRenderScale } from './gameScale'
import { SURF_HOP, SurfBlob } from './surfBlob'
import type { BlobDir } from '@shared/fieldFx'
import { Follower, picKey } from './follower'
import { getPlayRegion } from './neighbors'
import { bikeGirl } from './bikeState'
import { raise } from './liftSprite'
import { lastElevation, spriteDepth } from '@shared/elevation'
import { PLAYER_REACH } from '@shared/gymLamp'
import type { LampHolder } from './gymLamps'

const TILE = 16
const IDLE_MS = 120 // délai avant la pose fixe : un pas qui arrive un peu en retard ne fait pas « clignoter » l'ami

type GhostState = PlayerState & { girl?: boolean }
type Sheet = { key: string; frames: number } | null
export interface HeroSheets {
  foot: Sheet
  bike: Sheet
  surf: Sheet
}

interface Ghost {
  sprite: Phaser.GameObjects.Sprite
  label: Phaser.GameObjects.Text
  last: PlayerState // dernier état reçu (case = fin de la file)
  queue: PlayerState[] // pas à jouer, dans l'ordre
  flip: boolean
  walking: boolean
  idle?: Phaser.Time.TimerEvent
  pet: Follower // son monstre qui le suit
  at: { x: number; y: number } // case du dernier pas joué
  z: number // hauteur précédente (previousElevation) : au-dessus ou sous le pont
  surf: boolean // état Surf du dernier pas joué
  blob?: SurfBlob // sa monture (absente sans image)
}

// Les autres joueurs sur la carte : sprite du dresseur (de la ROM), nom au-dessus, sans collision.
// Les positions reçues (réseau irrégulier, surtout par le relais) sont mises en FILE et jouées pas à pas :
// un pas n'est jamais coupé, un retard est rattrapé en accélérant, un saut de plusieurs cases est instantané.
export class GhostLayer {
  view?: (dir: GhostState['dir'], x: number, y: number) => GhostState['dir'] // direction à dessiner (Monde Distorsion)
  private items = new Map<string, Ghost>()
  private elevAt: (x: number, y: number) => number = () => 3 // hauteur d'une case de la carte affichée (MapScene)

  setElevation(fn: (x: number, y: number) => number): void {
    this.elevAt = fn
  }

  // Hauteur d'un ami posé directement (arrivée, saut) : celle de sa case, 3 sur une case 0 / 15.
  private startZ(x: number, y: number): number {
    const t = this.elevAt(x, y)
    return t === 0 || t === 15 ? 3 : t
  }

  // `frames` : nombre d'images de la planche du dresseur ; null = pas de planche (carré de secours).
  // `surfSheet` : planche du joueur sur l'eau ; `bikeSheet` : planche à vélo (null si absentes).
  constructor(
    private scene: Phaser.Scene,
    private sheet: string | null,
    private frames: number,
    private surfSheet: { key: string; frames: number } | null = null,
    private bikeSheet: { key: string; frames: number } | null = null,
    private blobDirs: BlobDir[] | null = null, // monture de Surf sous l'ami assis sur sa planche
    private diveSheet: { key: string; frames: number } | null = null, // plongeur (image de la ROM) : ami sous l'eau
    private otherHero: HeroSheets | null = null // Sinnoh : planches de l'autre héros
  ) {
    scene.input?.mouse?.disableContextMenu() // clic droit sur un ami = menu du jeu, pas celui du navigateur
  }

  // Amis présents et leur compagnon (effets de terrain).
  fxActors(): { sprite: Phaser.GameObjects.Sprite; z: number; bike: boolean; pet: ReturnType<Follower['ground']> }[] {
    return [...this.items.values()].map((g) => ({ sprite: g.sprite, z: g.z, bike: !!g.last.bike, pet: g.pet.ground() }))
  }

  // Sprite d'un joueur affiché ici (mode spectateur : la caméra le suit).
  spriteOf(name: string): Phaser.GameObjects.Sprite | null {
    return this.items.get(name)?.sprite ?? null
  }

  // Met à jour la liste des joueurs visibles ici (ceux d'une autre carte sont retirés).
  set(list: [string, PlayerState][]): void {
    const keep = new Set(list.map(([n]) => n))
    for (const [name, g] of this.items) {
      if (!keep.has(name)) {
        this.scene.tweens.killTweensOf([g.sprite, g.label])
        g.idle?.remove()
        g.pet.destroy()
        g.sprite.destroy()
        g.label.destroy()
        this.items.delete(name)
      }
    }
    for (const [name, s] of list) this.place(name, s)
    // couleurs des pseudos : choix de chacun, sinon une couleur libre (au-delà de 8 joueurs : doublons)
    const colors = assignNameColors(list.map(([n, s]) => ({ id: n, pref: s.nameColor ?? -1 })))
    for (const [name, g] of this.items) this.styleLabel(g.label, colors.get(name) ?? '#ffffff')
  }

  // Pseudo net : texture du texte à la résolution réelle de l'écran (caméra zoomée ×k), lissée.
  private styleLabel(label: Phaser.GameObjects.Text, color: string): void {
    if (label.style.color !== color) label.setColor(color)
    const res = Math.max(2, getRenderScale() * 2)
    if (label.style.resolution !== res) label.setResolution(res)
    label.texture.setFilter(Phaser.Textures.FilterMode.LINEAR)
  }

  /** Les amis et leurs compagnons, à l'écran (le Monde Distorsion les couche avec leur surface). */
  sprites(): Phaser.GameObjects.Sprite[] {
    return [...this.items.values()].flatMap((g) => (g.pet.image ? [g.sprite, g.pet.image] : [g.sprite]))
  }

  /** Nom de l'ami qui se tient sur cette case (Souterrain : on le salue). */
  nameAt(x: number, y: number): string | undefined {
    return [...this.items].find(([, g]) => g.at.x === x && g.at.y === y)?.[0]
  }

  /** Lampes des amis dans les salles noires d'Unionpolis. */
  lamps(): LampHolder[] {
    return [...this.items].filter(([, g]) => !g.last.spectator).map(([name, g]) => ({ id: `ami-${name}`, sprite: g.sprite, dir: g.last.dir, x: g.at.x, y: g.at.y, reach: PLAYER_REACH, lit: true }))
  }

  private place(name: string, s: PlayerState): void {
    const g = this.items.get(name)
    if (!g) {
      const [px, py] = pixel(s)
      const skin = friendSkin(getPlayRegion(), s.look, s.girl)
      const sprite = this.scene.add.sprite(px, py, (skin && ensureAvatarTexture(this.scene, getPlayRegion(), skin)) || (this.sheet ?? 'player')).setOrigin(0.5, 1).setDepth(spriteDepth(py, this.startZ(s.x, s.y))).setAlpha(0.9).setData('player', true)
      const label = this.scene.add
        .text(px, py - 22, name, { fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: '7px', color: '#ffffff', stroke: '#000000', strokeThickness: 1.6, resolution: Math.max(2, getRenderScale() * 2) })
        .setOrigin(0.5, 1)
        .setDepth(50)
      // Clic droit sur l'ami : menu « Proposer un échange / un combat » (game/PlayerMenu.tsx, événement 'pokecoop:player-menu').
      sprite.setInteractive({ useHandCursor: false }).on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!p.rightButtonDown()) return
        const ev = p.event as MouseEvent
        window.dispatchEvent(new CustomEvent('pokecoop:player-menu', { detail: { peerId: name, x: ev.clientX, y: ev.clientY } }))
      })
      const ref: { g?: Ghost } = {}
      const st = (): PlayerState | undefined => ref.g?.last
      const pet = new Follower(this.scene, sprite, s.x, s.y, s.dir, false, () => !st()?.surf && !st()?.bike && !st()?.spectator, () => (st()?.pet ? picKey(st()!.pet!, st()!.petForm) : null), false, () => ({ female: !!st()?.petFemale, shiny: !!st()?.petShiny }))
      pet.view = (d, x, y) => this.view?.(d, x, y) ?? d
      const ng: Ghost = { surf: !!s.surf, sprite, label, last: s, queue: [], flip: false, walking: false, pet, at: { x: s.x, y: s.y }, z: this.startZ(s.x, s.y) }
      ref.g = ng
      pet.applyDex()
      this.items.set(name, ng)
      if (this.blobDirs && this.surfSheet) {
        const surfKey = this.surfSheet.key
        ng.blob = new SurfBlob(this.scene, sprite, this.blobDirs, () => ({ on: sprite.texture.key === surfKey, dir: ng.last.dir }))
      }
      this.pose(ng, s, null)
      return
    }
    const plan = planGhost(g.last, s)
    const petChanged = g.last.pet !== s.pet || g.last.petForm !== s.petForm || g.last.petFemale !== s.petFemale || g.last.petShiny !== s.petShiny
    g.last = s
    if (petChanged) g.pet.applyDex()
    if (plan === 'same') {
      if (!g.walking && g.queue.length === 0) g.surf = !!s.surf
      // Battement de coeur ou demi-tour : nouvelle direction, sans toucher à un pas en cours.
      if (!g.walking && g.queue.length === 0) this.pose(g, s, null)
      return
    }
    if (plan === 'jump') {
      // Téléportation (porte, chute, gros retard) : on vide la file et on pose l'ami directement.
      this.scene.tweens.killTweensOf([g.sprite, g.label])
      g.queue = []
      g.walking = false
      g.blob?.release()
      g.surf = !!s.surf
      g.idle?.remove()
      const [px, py] = pixel(s)
      g.z = this.startZ(s.x, s.y)
      g.sprite.setPosition(px, py).setDepth(spriteDepth(py, g.z))
      g.pet.snapUnder(s.x, s.y, true)
      g.at = { x: s.x, y: s.y }
      g.label.setPosition(px, py - 22)
      this.pose(g, s, null)
      return
    }
    g.queue.push(s)
    if (!g.walking) this.next(g)
  }

  // Joue le pas suivant de la file (ou passe en pose fixe s'il n'y en a plus).
  private next(g: Ghost): void {
    if (!g.sprite.active) return // carte enlevée pendant le pas
    const s = g.queue.shift()
    if (!s) {
      g.walking = false
      g.idle?.remove()
      g.idle = this.scene.time.delayedCall(IDLE_MS, () => {
        if (!g.walking) this.pose(g, g.last, null)
      })
      return
    }
    g.idle?.remove()
    g.walking = true
    g.flip = !g.flip
    // allure de l'ami (ROM : marche 16 images, course et Surf 8, vélo 6) ; en retard : plus vite pour rattraper
    const gait = gaitOf(!!s.surf, !!s.bike, !!s.run)
    const late = g.queue.length
    const base = stepMs(gait)
    // il monte sur sa monture ou en descend : même saut que le joueur
    const hop = !!s.surf !== g.surf && Math.abs(s.x - g.at.x) + Math.abs(s.y - g.at.y) === 1
    const down = hop && !s.surf
    g.surf = !!s.surf
    const look = down ? { ...s, surf: true } : s // assis jusqu'à l'atterrissage
    const duration = hop ? SURF_HOP.dur * GBA_FRAME_MS : late >= 3 ? base * 0.5 : late >= 1 ? base * 0.75 : base
    const foot = g.flip ? 1 : 0
    let shown = ''
    const anim = (ms: number): void => {
      const p = stepPose(gait, (ms / GBA_FRAME_MS) * (base / duration), foot, true)
      const k = `${p.walk}${p.run}`
      if (k === shown) return
      shown = k
      this.pose(g, look, p.walk, p.run)
    }
    anim(0)
    if (hop) {
      const [wx, wy] = down ? pixel(g.at) : pixel(s)
      g.blob?.hold(wx, wy, s.dir, down, spriteDepth(wy, g.z))
    }
    const y0 = g.sprite.y
    let t0 = this.scene.time.now
    const [px, py] = pixel(s)
    if (down) g.pet.snapUnder(s.x, s.y, true) // pas sur l'eau : il sort au pas suivant
    else g.pet.step(g.at.x, g.at.y, s.x, s.y, duration, false)
    g.z = lastElevation(g.z, this.elevAt(s.x, s.y), this.elevAt(g.at.x, g.at.y))
    g.at = { x: s.x, y: s.y }
    this.scene.tweens.add({
      targets: g.sprite,
      x: px,
      y: py,
      duration,
      onStart: () => (t0 = this.scene.time.now),
      onUpdate: (tw) => {
        if (hop) g.sprite.y = y0 + (py - y0) * tw.progress - Math.sin(Math.PI * tw.progress) * SURF_HOP.arc
        g.sprite.setDepth(spriteDepth(g.sprite.y, g.z))
        anim(this.scene.time.now - t0)
      },
      onComplete: () => {
        if (hop) {
          g.sprite.y = py
          g.blob?.release()
          if (down) {
            shown = ''
            this.pose(g, s, null)
          }
        }
        this.next(g)
      }
    })
    this.scene.tweens.add({ targets: g.label, x: px, y: py - 22, duration })
  }

  private pose(g: Ghost, state: GhostState, walk: 0 | 1 | null, run = false): void {
    if (!g.sprite.active) return
    const s = this.view ? { ...state, dir: this.view(state.dir, state.x, state.y) } : state
    g.sprite.setFlipX(s.dir === 'right')
    const kind = ghostSheet(s, !!this.surfSheet, !!this.bikeSheet, !!this.diveSheet)
    const ride = kind === 'dive' ? this.diveSheet : kind === 'surf' ? this.surfSheet : kind === 'bike' ? this.bikeSheet : null
    const skin = ride ? null : friendSkin(getPlayRegion(), s.look, s.girl)
    const key = skin && ensureAvatarTexture(this.scene, getPlayRegion(), skin)
    if (key) {
      if (g.sprite.texture.key !== key) g.sprite.setTexture(key)
      g.sprite.setFrame(poseFrame(g.sprite.texture.frameTotal - 1, s.dir, walk, run)) // frameTotal compte __BASE
      return
    }
    if (!this.sheet) return
    // ami qui a choisi l'autre héros : sa planche, si la carte la fournit (sinon la nôtre)
    const other = typeof s.girl === 'boolean' && s.girl !== bikeGirl() ? this.otherHero?.[kind === 'dive' ? 'foot' : kind] : null
    if (other) {
      if (g.sprite.texture.key !== other.key) g.sprite.setTexture(other.key)
      g.sprite.setFrame(kind === 'foot' ? poseFrame(other.frames, s.dir, walk, run) : frameFor(other.frames, s.dir, kind === 'surf' ? null : walk))
      return
    }
    if (ride) {
      if (g.sprite.texture.key !== ride.key) g.sprite.setTexture(ride.key)
      g.sprite.setFrame(frameFor(ride.frames, s.dir, kind === 'surf' || kind === 'dive' ? null : walk))
    } else {
      if (g.sprite.texture.key !== this.sheet) g.sprite.setTexture(this.sheet)
      g.sprite.setFrame(poseFrame(this.frames, s.dir, walk, run))
    }
  }

  // À chaque image : les compagnons des amis avancent.
  update(delta: number): void {
    for (const g of this.items.values()) g.pet.update(delta)
  }

  // Relief : amis, pseudos et compagnons affichés plus haut selon la case sous leurs pieds.
  applyLift(at: (from: { x: number; y: number }, to: { x: number; y: number }, p: number, z: number) => number): void {
    for (const g of this.items.values()) {
      const here = { x: g.sprite.x, y: g.sprite.y }
      const lift = at(here, here, 0, g.z)
      raise(g.sprite, lift)
      raise(g.label, lift)
      g.pet.applyLift((from, to, p) => at(from, to, p, g.z))
    }
  }

  clear(): void {
    this.set([])
  }
}

function pixel(s: { x: number; y: number }): [number, number] {
  return [s.x * TILE + TILE / 2, s.y * TILE + TILE]
}

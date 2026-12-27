// Unys : la tache posée sur la carte (herbe qui bouge, eau, poussière, ombre), ses images et son bruit, tirés de la ROM.
// Le tirage et le contenu sont côté principal (main/unysSpots) ; ici on la montre et on sait si le joueur y arrive.
import type Phaser from 'phaser'
import { isWaterSpot, SPOT, type UnysSpot, type UnysSpotArt, type UnysSpotEntry } from '@shared/unysSpots'
import { audio } from '../audio'

const TILE = 16
const OVER_TOP = 100 // profondeur du décor haut de la carte (MapScene)
const VOLUMES = [127, 90, 60, 40] // volume du jeu, par tranche de 5 cases entre le joueur et la tache

export function spotVolume(at: { x: number; y: number }, hero: { x: number; y: number }): number {
  return VOLUMES[Math.min(3, Math.floor(Math.max(Math.abs(at.x - hero.x), Math.abs(at.y - hero.y)) / 5))] / 127
}

interface Shown extends UnysSpot {
  stop?: () => void
}

let shown: Shown | null = null
let cast: { x: number; y: number } | undefined
const arts = new Map<string, Promise<UnysSpotArt | null>>()

export const unysSpotHere = (x: number, y: number): boolean => shown?.x === x && shown.y === y
export const unysSpotCell = (): { x: number; y: number } | null => shown
/** La canne part vers cette case ; la demande de pêche la reprend. */
export const unysCast = (x: number, y: number): void => void (cast = { x, y })
export const unysCastCell = (): { x: number; y: number } | undefined => cast

/** Enlève la tache de l'écran ; `tell` : elle disparaît aussi pour la partie (combat, scène, habitant dessus). */
export function unysSpotClear(tell = false): void {
  if (tell && shown) void window.api.unysSpot({ op: 'drop' })
  shown?.stop?.()
  shown = null
}

/** Le joueur est sur la tache : elle s'en va, le principal dit ce qu'elle donne. */
export async function unysSpotTake(group: number, index: number, x: number, y: number): Promise<UnysSpotEntry | null> {
  unysSpotClear()
  return (await window.api.unysSpot({ op: 'enter', group, index, x, y })) as UnysSpotEntry | null
}

function draw(scene: Phaser.Scene, at: Shown, art: UnysSpotArt, key: string): void {
  const texture = `spot-${key}`
  const show = (): void => {
    if (shown !== at || !scene.sys.isActive()) return
    // l'ombre et les herbes hautes passent par-dessus le décor haut, l'eau reste sous le joueur, le reste se range avec les personnages
    const feet = (at.y + 1) * TILE
    const depth = at.kind === SPOT.shadow ? OVER_TOP + 1 : at.kind === SPOT.tallGrass ? OVER_TOP + feet / 100000 : (isWaterSpot(at.kind) ? feet - TILE : feet - 1) / 1000
    const sprite = scene.add.sprite(at.x * TILE + TILE / 2 + art.x, at.y * TILE + TILE / 2 + art.y, texture, 0).setOrigin(0, 0).setDepth(depth).setData('feet', feet) // posée par son coin : la vue en 3D la range à sa case
    let frame = 0
    const hero = (): { x: number; y: number } => (scene as { getTile?: () => { x: number; y: number } }).getTile?.() ?? at
    const sound = (): void => void (art.se >= 0 && void audio.playSe(art.se, 0, spotVolume(at, hero())))
    sound()
    const timer = scene.time.addEvent({
      delay: art.ms,
      loop: true,
      callback: () => {
        frame = (frame + 1) % art.frames
        sprite.setFrame(frame)
        if (!frame) sound()
      }
    })
    const gone = (): void => void (shown === at && unysSpotClear())
    scene.events.once('shutdown', gone)
    at.stop = () => {
      timer.remove()
      sprite.destroy()
      scene.events.off('shutdown', gone)
    }
  }
  if (scene.textures.exists(texture)) return show()
  const img = new Image()
  img.onload = () => {
    if (!scene.textures.exists(texture)) scene.textures.addSpriteSheet(texture, img, { frameWidth: art.w, frameHeight: art.h })
    show()
  }
  img.src = `data:image/png;base64,${art.png}`
}

/** Après un pas : la tache que la partie garde (null : aucune ; undefined : pas à Unys). */
export function unysSpotShow(scene: Phaser.Scene | null | undefined, spot: UnysSpot | null | undefined, group: number, index: number): void {
  if (!spot || !scene) return unysSpotClear()
  if (shown && shown.x === spot.x && shown.y === spot.y && shown.kind === spot.kind && shown.stop) return
  unysSpotClear()
  const at: Shown = (shown = { ...spot })
  const key = `${group}-${index}-${spot.kind}`
  let art = arts.get(key)
  if (!art) arts.set(key, (art = window.api.unysSpot({ op: 'art', kind: spot.kind, group, index }) as Promise<UnysSpotArt | null>))
  void art.then((a) => a && shown === at && draw(scene, at, a, `${key}-${a.png.length}`)).catch((e) => console.error('[tache]', e))
}

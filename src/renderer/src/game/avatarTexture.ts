import { addPaddedSheet } from './paddedSheet'
import type Phaser from 'phaser'
import type { Region } from '@shared/game'
import { nearest } from '@shared/skin/nearest'
import { HEROES, packSkins, isSkinRegion, SKIN_REGIONS, unpackSkins, type Skin, type SkinRegion, type Skins } from '@shared/skin/skins'
import { drawSheet, dropWardrobe, fits, openWardrobe, render, wardrobe, type View, type Wardrobe } from '@shared/skin/wardrobe'

// Mes skins (lus dans le profil au lancement, mis à jour par l'écran « Mon personnage ») ; null = aucun créé.
let mine: Skins | null = null
let myNameColor = -1 // couleur de mon pseudo vue par les amis (-1 = au hasard)
export const getMyNameColor = (): number => myNameColor
export function setMyNameColor(c: number): void {
  myNameColor = c
}
export function setMySkins(s: Skins | null): void {
  mine = s
}
/** Mes skins pour les amis : ceux de tous les jeux (Arène), ou seulement celui du jeu en cours. */
export const getMyLook = (only?: Region): number[] | null => (mine ? packSkins(mine.own, only) : null)

// Garde-robes : personnages lus dans la ROM de chaque jeu, à la demande (gardés en mémoire, jamais enregistrés).
const loading = new Map<SkinRegion, Promise<Wardrobe | null>>()
export function loadWardrobe(r: SkinRegion): Promise<Wardrobe | null> {
  const had = wardrobe(r)
  if (had) return Promise.resolve(had)
  let job = loading.get(r)
  if (!job) {
    job = window.api
      .getSkinSheets(r)
      .then((s) => (s ? openWardrobe(r, s) : null))
      .catch(() => null)
      .finally(() => loading.delete(r))
    loading.set(r, job)
  }
  return job
}
/** Jeux dont la ROM est là (les autres sont oubliés), l'un après l'autre ; `onStep` : le jeu qui va être lu, pour la barre de chargement. */
export async function loadWardrobes(onStep?: (r: SkinRegion, n: number, total: number) => void): Promise<Partial<Record<SkinRegion, Wardrobe>>> {
  const roms = await window.api.listRoms().catch(() => ({}) as Awaited<ReturnType<typeof window.api.listRoms>>)
  const out: Partial<Record<SkinRegion, Wardrobe>> = {}
  const here = SKIN_REGIONS.filter((r) => roms[r] || dropWardrobe(r))
  for (const [n, r] of here.entries()) {
    if (onStep && !wardrobe(r)) {
      onStep(r, n, here.length)
      await new Promise((ok) => setTimeout(ok, 30)) // laisse l'écran se dessiner avant la découpe
    }
    const w = await loadWardrobe(r)
    if (w) out[r] = w
  }
  return out
}

/** Avant d'ouvrir une partie : les personnages de ce jeu, et mon skin s'il restait à calculer (ROM ajoutée depuis). */
export async function prepareSkin(r: Region): Promise<void> {
  if (!isSkinRegion(r)) return
  const w = await loadWardrobe(r)
  if (!w || !mine) return
  const own = mine.own[r], model = mine.own[mine.model]
  if ((own && fits(w, own)) || !model || mine.model === r) return
  const from = await loadWardrobe(mine.model)
  if (from && fits(from, model)) mine.own[r] = nearest(mine.model, model, r, mine.rank[r] ?? 0)
}
/** Mon personnage à pied dans ce jeu ; null = la planche du héros de la carte. */
export function mySkin(r: Region, girl: boolean): Skin | null {
  if (!isSkinRegion(r)) return null
  const w = wardrobe(r), s = mine?.own[r]
  if (!w) return null
  if (s && fits(w, s)) return s
  // sans skin : le héros choisi au début ; la carte n'a que la planche du garçon à Kanto et Hoenn
  return girl && (r === 'kanto' || r === 'hoenn') ? [HEROES[r][1], HEROES[r][1], 0, 0] : null
}
/** Celui d'un ami, d'après ce qu'il envoie. */
export function friendSkin(r: Region, look: number[] | undefined, girl?: boolean): Skin | null {
  if (!isSkinRegion(r)) return null
  const w = wardrobe(r), s = unpackSkins(look)[r]
  if (w && s && fits(w, s)) return s
  return w && girl && (r === 'kanto' || r === 'hoenn') ? [HEROES[r][1], HEROES[r][1], 0, 0] : null
}

export async function loadMyLook(): Promise<void> {
  try {
    const p = await window.api.getProfile()
    mine = p.skins
    myNameColor = p.nameColor ?? -1
  } catch {
    mine = null
  }
}

function canvasOf(width: number, height: number, data: Uint8ClampedArray): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  c.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return c
}
/** Image d'une vue (lignes vides du haut enlevées : `from`), en adresse à poser dans une balise img. */
export function viewUrl(v: View, from = 0): string {
  const h = v.h - from, data = new Uint8ClampedArray(v.w * h * 4)
  for (let i = 0; i < v.w * h; i++) {
    const c = v.px[i + from * v.w]
    if (c >= 0) data.set([c >> 16, (c >> 8) & 255, c & 255, 255], i * 4)
  }
  return canvasOf(v.w, h, data).toDataURL()
}

/** Joueur de l'Arène, de face, dessiné avec une ROM que j'ai parmi les jeux qu'il a envoyés. */
export async function lookUrl(look: number[]): Promise<string | null> {
  const own = unpackSkins(look), roms = await loadWardrobes()
  for (const r of SKIN_REGIONS) {
    const w = roms[r], s = own[r]
    if (w && s && fits(w, s)) return viewUrl(render(w, s))
  }
  return null
}

// Texture Phaser d'un skin (créée une fois, réutilisée) ; renvoie sa clé, ou null sans ROM. Images 0 à 8 comme les PNJ, 18 avec la course.
export function ensureAvatarTexture(scene: Phaser.Scene, r: Region, skin: Skin): string | null {
  if (!isSkinRegion(r)) return null
  const key = `avatar-${r}-${skin.join('-')}`
  if (!scene.textures.exists(key)) {
    const w = wardrobe(r), s = w && drawSheet(w, skin)
    if (!s) return null
    addPaddedSheet(scene.textures, key, canvasOf(s.width, s.height, s.data), s.width / s.frames, s.height)
  }
  return key
}

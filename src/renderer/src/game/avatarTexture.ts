import type Phaser from 'phaser'
import { lookKey, type Look, type PieceLists } from '@shared/avatar'
import { composeSheet, FRAME_H, FRAME_W, pieceChoices, type PartSheet } from '@shared/avatarRom'

// Mon apparence (lue dans le profil au lancement, mise à jour par l'écran « Mon personnage »).
let mine: Look | null = null
// Planches de marche de la ROM (gardées en mémoire, jamais enregistrées).
let parts: Record<number, PartSheet> | null = null
let pieces: PieceLists | null = null
let myNameColor = -1 // couleur de mon pseudo vue par les amis (-1 = au hasard)
export const getMyNameColor = (): number => myNameColor
export function setMyNameColor(c: number): void {
  myNameColor = c
}

export function getMyLook(): Look | null {
  return parts ? mine : null // sans ROM : sprite d'origine de Red
}
export function setMyLook(l: Look | null): void {
  mine = l
}
export async function loadAvatarParts(): Promise<boolean> {
  if (parts) return true
  try {
    parts = await window.api.getAvatarParts()
    pieces = parts ? pieceChoices(parts) : null
  } catch {
    parts = null
  }
  return !!parts
}
// Pièces proposées (numéros d'image ROM), null sans ROM.
export function getPieceChoices(): PieceLists | null {
  return pieces
}
export async function loadMyLook(): Promise<void> {
  await loadAvatarParts()
  try {
    const p = await window.api.getProfile()
    mine = p.look
    myNameColor = p.nameColor ?? -1
  } catch {
    mine = null
  }
}

// count = 1 : seulement l'image de face (vignettes).
export function lookCanvas(look: Look, count?: number): HTMLCanvasElement | null {
  const s = parts ? composeSheet(parts, look, count) : null
  if (!s) return null
  const c = document.createElement('canvas')
  c.width = s.width
  c.height = s.height
  c.getContext('2d')!.putImageData(new ImageData(s.data as unknown as Uint8ClampedArray<ArrayBuffer>, s.width, s.height), 0, 0)
  return c
}

// Texture Phaser d'une apparence (créée une fois, réutilisée) ; renvoie sa clé, ou null sans ROM. Images 0 à 8 comme les PNJ.
export function ensureAvatarTexture(scene: Phaser.Scene, look: Look): string | null {
  const key = `avatar-${lookKey(look)}`
  if (!scene.textures.exists(key)) {
    const canvas = lookCanvas(look)
    if (!canvas) return null
    const tex = scene.textures.addCanvas(key, canvas)
    if (tex) for (let i = 0; i < canvas.width / FRAME_W; i++) tex.add(i, 0, i * FRAME_W, 0, FRAME_W, FRAME_H) // 9 images, 18 avec la course
  }
  return key
}

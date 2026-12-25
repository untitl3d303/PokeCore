// Quels dessins pour la créature qui suit (réglage « Suivi ») et quelle image en montrer.
import type { Direction } from './maps'
import { petFrame } from './johtoFollower'

// 'game' = chaque jeu garde les siens ; 'icon' = petites icônes à 2 images ; 'hgss' = dessins de terrain HeartGold
export type FollowChoice = 'game' | 'icon' | 'hgss'
export type FollowKind = 'icon' | 'pet'

export const normalizeFollow = (v: unknown): FollowChoice => (v === 'icon' || v === 'hgss' ? v : 'game')

/** Version sans la ROM HeartGold (région fermée) : le réglage ne compte pas. */
export const effectiveFollow = (choice: FollowChoice, playable: boolean): FollowChoice => (playable ? choice : 'game')

/** Faut-il demander le dessin de terrain ? Toujours à Johto : ses scripts en dépendent, quel que soit l'aspect. */
export const followWantsSheet = (choice: FollowChoice, johto: boolean): boolean => johto || choice === 'hgss'

/** Dessin affiché ; sans dessin de terrain (ROM absente, espèce trop récente), l'icône. */
export function followSkin(choice: FollowChoice, johto: boolean, hasSheet: boolean): FollowKind {
  return hasSheet && (choice === 'hgss' || (choice === 'game' && johto)) ? 'pet' : 'icon'
}

/** Image et retournement. L'icône est de profil (vers la gauche) : retournée vers la droite, gardée de face ou de dos. */
export function followPose(kind: FollowKind, dir: Direction, ms: number, poseMs: number, flip: boolean): { frame: number; flip: boolean } {
  if (kind === 'pet') return { frame: petFrame(dir, ms, poseMs), flip: false }
  return { frame: Math.floor(ms / poseMs) % 2, flip: dir === 'right' ? true : dir === 'left' ? false : flip }
}

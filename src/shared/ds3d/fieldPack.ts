// Décor d'Unys prêt pour la carte graphique : préparé dans le fil du décor (main/nds/gen5/gen5FieldPack), envoyé tel quel
// à la fenêtre. Un modèle = une seule suite de sommets, triée en passages ; ses textures sont citées par leur nom
// (empreinte de leur contenu), partagées entre modèles. Repère : unités du jeu (case = 16), z vers le sud.

import type { FieldAnim, FieldPoses } from './fieldAnim'
import type { FieldAir } from './fieldLight'

/** Octets par sommet : position 3 x f32, texture 2 x f32 (en texels), couleur 4 x u8 (a = opacité ; sommet éclairé : rgb =
 *  sa normale * 127 + 128), fiche 4 x u16, puis 4 x u8 : animation (0 aucune), lumières du matériau (bits 0-3) | éclairé (16)
 *  | brouillard (32), puis identifiant de polygone (contours). */
export const FIELD_STRIDE = 36
export const AT_EXTRA = 32
export const EXTRA_LIT = 16
export const EXTRA_FOG = 32
export const AT_UV = 12
export const AT_COLOR = 20
export const AT_TEX = 24 // x, y, couche dans la planche de la carte graphique (posés à l'envoi), puis les drapeaux

// drapeaux du sommet : tailles (log2, 4 bits chacune), répétitions (2 bits : 0 bord étiré, 1 répété, 2 miroir), faces montrées, texture ou non
export const fieldFlags = (w: number, h: number, wrapS: number, wrapT: number, cull: number, tex: boolean): number =>
  Math.log2(w) | (Math.log2(h) << 4) | (wrapS << 8) | (wrapT << 10) | (cull << 12) | (tex ? 1 << 14 : 0)

export interface FieldRange {
  first: number // sommets
  count: number
}

export interface FieldModel {
  id: string
  vertices: Uint8Array // FIELD_STRIDE octets par sommet ; l'opaque d'abord, puis le transparent
  solid: FieldRange // écrit la profondeur (pixels opaques ; ceux d'une texture à moitié transparente aussi)
  clear: FieldRange // mélangé, sans écrire la profondeur
  textures: { id: string; first: number; count: number }[] // sommets de chaque texture (une texture peut revenir)
  box: number[] // x0 y0 z0 x1 y1 z1 autour du point de pose
  anims: FieldAnim[] // animation n : rang n - 1
  poses: FieldPoses | null // modèle articulé ou porte ; les plages ci-dessus sont celles de la première pose
}

export interface FieldTexture {
  id: string
  w: number
  h: number
  rgba: Uint8Array
}

/** Sol d'une couche : hauteur aux quatre coins de chaque case (nord-ouest, nord-est, sud-ouest, sud-est). */
export interface FieldBlock {
  bx: number
  bz: number
  models: string[] // modèles posés ici, un nom par pose
  at: Float32Array // x y z de chaque pose
  doors: { at: number; x: number; y: number }[] // modèles posés qui sont des portes, et leur case dans le monde
  side: number // cases par côté
  tiles?: Uint8Array // cases à effet : [classe, drapeaux] par case (fieldTiles)
  ground: Float32Array[] // par couche : side * side * 4 ; NaN = pas de sol
}

export interface FieldReply {
  blocks: FieldBlock[]
  models: FieldModel[] // seulement ceux que la demande ne connaissait pas
  textures: FieldTexture[]
}

export interface FieldZone {
  zone: number
  matrix: string // deux zones de même nom partagent leurs blocs
  block: number // côté d'un bloc, en unités
  width: number // blocs de la matrice
  height: number
  origin: [number, number] // coin nord-ouest de la carte jouée, en unités
  camera: import('./fieldCamera').FieldCameraData
  air: FieldAir
  season?: number
}

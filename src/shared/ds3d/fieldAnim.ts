// Ce qui bouge dans le décor 3D, calcul pur : par matériau animé, un glissement de texture et une image à montrer ;
// par modèle articulé, des poses toutes faites ; les portes. Le temps est en images du jeu (30 par seconde).

export const GAME_FPS = 30
export const ANIM_SLOTS = 24

export interface FieldTrack {
  period: number
  times: number[] // images où ça change, la première à 0
  uv: number[] // par temps : su sv du dv, en texels
  textures: string[] | null // par temps : l'image montrée
}
/** Une piste, ou quatre : matin, jour, soir, nuit. */
export type FieldAnim = FieldTrack[]

export function trackAt(t: FieldTrack, frame: number): number {
  const f = frame % t.period
  let i = 0
  while (i + 1 < t.times.length && t.times[i + 1] <= f) i++
  return i
}

/** Poses d'un modèle articulé, à la suite dans ses sommets. */
export interface FieldPoses {
  vertices: number // par pose
  count: number
  frames: number // durée en images du jeu
  door: boolean // porte : de fermée (première) à ouverte (dernière), commandée par le jeu
}

export const loopPose = (p: FieldPoses, frame: number): number => (p.door ? 0 : Math.floor(((frame % p.frames) * p.count) / p.frames))

/** Une porte commandée par le jeu : case (du monde), sens, heure du dernier ordre en ms. */
export interface FieldDoor {
  x: number
  y: number
  open: boolean
  at: number
}

export function doorPose(p: FieldPoses, door: FieldDoor, ms: number): number {
  const t = Math.min(1, Math.max(0, ((ms - door.at) * GAME_FPS) / (1000 * p.frames)))
  return Math.round((door.open ? t : 1 - t) * (p.count - 1))
}

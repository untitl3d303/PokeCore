// Ce que le moteur attend d'un terrain refait, et ce qu'un terrain refait reçoit du moteur.
import type { Program } from '../glcore'
import type { Mon, Piece } from '../mon'
import type { FrameInput, Renderer } from '../renderer'
import type { Detail } from './budget'

export interface DrawItem {
  mon: Mon
  piece: Piece
}

export interface StageArt {
  /** dessine les couches du décor ; faux : pas prêt (ou écarté), le décor de la console est dessiné à sa place */
  draw(frame: FrameInput, list: DrawItem[]): boolean
  /** profondeur de ce qui pousse devant les pieds, pour que le contour ne passe pas par-dessus */
  occlude(frame: FrameInput): void
  dispose(): void
}

export interface Painter {
  draw(frame: FrameInput, list: DrawItem[], detail: Detail): void
  occlude(frame: FrameInput, detail: Detail): void
}

/** de quoi préparer un terrain */
export interface Build {
  gl: WebGL2RenderingContext
  renderer: Renderer
  layers: Mon[]
  /** nom du lieu dans la ROM (btl_G_<lieu>) */
  place: string
  /** image de référence, sans {#Mon} */
  frame: FrameInput
  bag: import('./gpu').Bag
  /** laisse passer une image ; lève si le combat est fini */
  breathe(): Promise<void>
  /** programme du décor refait, partagé par le moteur */
  program(key: string, vs: string, fs: string, attributes: string[]): Program
}

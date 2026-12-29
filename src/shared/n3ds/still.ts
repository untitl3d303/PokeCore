// Image fixe d'un monstre tirée de son modèle 3D (générations 6 et 7, écrans en 2D) : la fenêtre la dessine à la
// demande du processus principal. Types et canaux.
import type { DexAssets7 } from './dex'

export const STILL7_IPC = { render: 'still7:render', done: 'still7:done' } as const

/** côté des images demandées (celui des images de la DS) */
export const STILL7_SIZE = 96

export interface StillRequest {
  id: number
  assets: DexAssets7
}

/** face et dos en PNG (data URL), null si le rendu a échoué */
export interface StillPictures {
  front: string | null
  back: string | null
}

export interface Still7Api {
  onRender(listener: (request: StillRequest) => void): () => void
  done(id: number, pictures: StillPictures): void
}

export function still7Bridge(on: (channel: string, listener: (payload: any) => void) => () => void, send: (channel: string, ...args: unknown[]) => void): Still7Api {
  return {
    onRender: (listener) => on(STILL7_IPC.render, listener),
    done: (id, pictures) => send(STILL7_IPC.done, id, pictures)
  }
}

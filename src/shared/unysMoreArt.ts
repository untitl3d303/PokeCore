// Dessins des autres écrans de menu de Blanc 2 (lus par main/nds/gen5/gen5MenuArt).
import type { Placed } from './unysMenus'

export interface UnysMoreArt<I = string> {
  card: { front: I[]; hero: I[][]; badges: I; leaders: I; icons: Placed<I>[] } // devant : par nombre d'étoiles (0 à 5)
  region: { top: I }
  shop: { bg: I; cursor: Placed<I>; up: Placed<I>; down: Placed<I> }
  box: { main: I; side: I; walls: I[]; party: I; hand: Placed<I>; left: Placed<I>; right: Placed<I> }
  dex: { list: I; side: I; rows: I[]; info: I; habitat: I; habitatSide: I }
  fx: { evolution: UnysStageData; hatch: UnysStageData }
}

/** Ce que la ROM donne à une scène : particules (.spa), modèle du décor, ses animations et leur durée. */
export interface UnysStageData {
  spa: Uint8Array
  model: Uint8Array
  anims: Uint8Array[]
  frames: number
}

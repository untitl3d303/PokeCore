// Fonctions « à chaque pas » d'Émeraude (setstepcallback n ; blocs lus dans la ROM, main/gbaStepCallbacks.ts) :
// - cendres (Route 113) : l'herbe cendrée sous le pas redevient herbe normale (bloc de Vergazon si c'était le sien,
//   sinon celui de Vermilava) après `delay` images ; avec le Sac à Suie, le compteur de cendres monte (9999 au plus) ;
// - sol fendu : 3 images après le pas, le bloc devient un trou (trou de grotte si c'était le sol fendu de grotte,
//   sinon celui du Pilier Céleste) ; y remarcher fait tomber.
import { EM_CRACKED_FLOOR, EM_ONLY } from './gameProfile'
import type { ScriptState } from './scriptVm'

export interface StepCallbacks {
  ash?: { id: number; grass: number; normal: number; otherNormal: number; delay: number; item: number; var: number }
  crack?: { id: number; cracked: number; hole: number; otherHole: number }
  ice?: { id: number; cracked: number; broken: number; var: number; coords?: [number, number][] } // glace fine (shared/iceGym) : blocs fendu / cassé, variable ; coords = Grotte de Glace (Rouge Feu)
}

export const EM_ASH_GRASS = EM_ONLY | 0x24 // MB_ASHGRASS
export const CRACK_DELAY = 3 // images entre le pas et le trou (CrackedFloorPerStepCallback)
export const ASH_MAX = 9999

// Sac à Suie : une cendre de plus, seulement si le sac est dans le Sac (compteur de la ROM, 9999 au plus).
export async function collectAsh(
  ash: { item: number; var: number },
  api: { storyOp: (op: string, a: number[]) => Promise<number>; loadStory: () => Promise<ScriptState>; setStory: (s: ScriptState) => Promise<void> }
): Promise<void> {
  if (!(await api.storyOp('checkitem', [ash.item, 1]))) return
  const st = await api.loadStory()
  st.vars[ash.var] = Math.min(ASH_MAX, (st.vars[ash.var] ?? 0) + 1)
  await api.setStory(st)
}

export interface StepChange {
  block: number // bloc posé à la case
  frames: number // après ce nombre d'images
  ash?: boolean // cendres ramassées (si le Sac à Suie est dans le Sac)
}

// Effet du pas sur la case atteinte ; callback = setstepcallback de la carte, behavior = comportement d'origine,
// block = bloc actuel de la case (déjà changé : plus rien).
export function stepChange(fx: StepCallbacks | undefined, callback: number, behavior: number, block: number): StepChange | null {
  const ash = fx?.ash
  if (ash && callback === ash.id && behavior === EM_ASH_GRASS && block !== ash.normal && block !== ash.otherNormal) {
    return { block: block === ash.grass ? ash.normal : ash.otherNormal, frames: ash.delay, ash: true }
  }
  const c = fx?.crack
  if (c && callback === c.id && behavior === EM_CRACKED_FLOOR && block !== c.hole && block !== c.otherHole) {
    return { block: block === c.cracked ? c.hole : c.otherHole, frames: CRACK_DELAY }
  }
  return null
}

// Blocs à dessiner d'avance pour une carte qui utilise ces fonctions.
export function stepBlocks(fx: StepCallbacks, callbacks: number[]): number[] {
  const out: number[] = []
  if (fx.ash && callbacks.includes(fx.ash.id)) out.push(fx.ash.normal, fx.ash.otherNormal)
  if (fx.crack && callbacks.includes(fx.crack.id)) out.push(fx.crack.hole, fx.crack.otherHole)
  if (fx.ice && callbacks.includes(fx.ice.id)) out.push(fx.ice.cracked, fx.ice.broken)
  return out
}

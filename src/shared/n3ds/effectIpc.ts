// Canal qui envoie un effet d'Ultra-Soleil (séquence et ressources) à l'écran.
import type { Effect } from './effectTypes'

export const EFFECT7_IPC = { load: 'effect7:load' } as const

export type EffectReply = { ok: true; data: Effect } | { ok: false; error: string }

export interface Effect7Api {
  /** numéro d'attaque (1 à 728) ou d'effet commun (effectCommands : COMMON_EFFECTS, MEGA_FIRST + n) */
  load(number: number): Promise<EffectReply>
}

export function effect7Bridge(invoke: (channel: string, ...args: unknown[]) => Promise<any>): Effect7Api {
  return { load: (number) => invoke(EFFECT7_IPC.load, number) }
}

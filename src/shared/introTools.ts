// Gestes communs aux discours d'ouverture DS (Platine, HeartGold) : voiles, fondus et glissements.
import type { Stage } from './rowanStage'

export type Who = 'prof' | 'rival' | 'boy' | 'girl'
interface StageIo {
  stage: () => Stage
  set: (patch: Partial<Stage>) => void
  wait: (frames: number) => Promise<void>
}

export function introTools(io: StageIo) {
  const tween = async (frames: number, f: (k: number) => Partial<Stage>): Promise<void> => {
    for (let i = 1; i <= frames; i++) {
      await io.wait(1)
      io.set(f(i / frames))
    }
  }
  const layer = (who: Who, p: Partial<Stage['prof']>): Partial<Stage> => ({ [who]: { ...io.stage()[who], ...p } })
  return {
    tween,
    layer,
    clear: (): void => io.set({ page: null }),
    fadeOut: (): Promise<void> => tween(6, (k) => ({ veil: k })),
    fadeIn: (): Promise<void> => tween(6, (k) => ({ veil: 1 - k })),
    fade: (who: Who, to: 0 | 1, frames = 16): Promise<void> => {
      const from = io.stage()[who].a
      return tween(frames, (k) => layer(who, { a: from + (to - from) * k }))
    },
    // glissement de `step` pixels par image
    slide: async (who: Who, to: number, step = 4): Promise<void> => {
      while (io.stage()[who].x !== to) {
        await io.wait(1)
        const x = io.stage()[who].x
        io.set(layer(who, { x: x + Math.sign(to - x) * Math.min(step, Math.abs(to - x)) }))
      }
    }
  }
}

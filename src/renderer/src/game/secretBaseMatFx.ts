// Tapis et pièges des bases secrètes : ce qui se passe quand le joueur arrive sur une case (règles : shared/secretBaseMats).
// Tout est facultatif : bloc inconnu ou son absent = on ne fait rien, jamais de blocage (le joueur est toujours libéré).
import type { Direction } from '@shared/maps'
import type { DecorDef } from '@shared/decorations'
import { DOOR_OPEN_BOTTOM, DOOR_OPEN_TOP, DOOR_SE, GLITTER_BELL_AT, GLITTER_FRAMES, GLITTER_SE, doorBreak, sandCollapse, SAND_SE, shouldJumpAgain } from '@shared/secretBaseFx'
import { BALLOON_STEPS, JUMP_FRAMES, MAT_NOTE_DELAY, SPIN_FRAMES, decorsWithBehavior, jumpOffset, matKind, spinDirection, MB_BALLOON, MB_SOUND_MAT, BALLOON_SE, NOTE_SE, type MatKind } from '@shared/secretBaseMats'

// Bruit de chaque bloc de tapis de notes / ballon, rempli à l'arrivée dans la base (catalogue de la ROM + comportement des blocs).
let sounds = new Map<number, number>()
export function setMatSounds(catalog: DecorDef[], behaviorOfTile: ((tile: number) => number | undefined) | undefined): void {
  sounds = new Map()
  if (!behaviorOfTile) return
  decorsWithBehavior(catalog, behaviorOfTile, MB_SOUND_MAT).forEach((d, i) => NOTE_SE[i] !== undefined && sounds.set(d.tiles[0] & 0x3ff, NOTE_SE[i]))
  decorsWithBehavior(catalog, behaviorOfTile, MB_BALLOON).forEach((d, i) => BALLOON_SE[i] !== undefined && sounds.set(d.tiles[0] & 0x3ff, BALLOON_SE[i]))
}

export interface MatHost {
  active: () => boolean
  frames: (n: number) => Promise<void> // attend n images (60 par seconde)
  blockAt: (x: number, y: number) => number | undefined // bloc affiché sur la case
  setBlock: (x: number, y: number, id: number, impassable?: boolean) => void
  sparkle?: (x: number, y: number, frames: number) => void // paillettes posées sur la case (image de la ROM ; absentes = rien)
  here?: (x: number, y: number) => boolean // le joueur est toujours immobile sur cette case
  locked?: () => boolean // un dialogue ou une scène retient le joueur
  se: (n: number) => void
  lock: (on: boolean) => void
  pose: (dir: Direction) => void
  lift: (dy: number) => void // décale le joueur à la verticale (saut)
  facing: () => Direction
}

export const matAt = (behavior: number): MatKind | null => matKind(behavior)

export async function runMat(kind: MatKind, x: number, y: number, h: MatHost): Promise<void> {
  try {
    if (kind === 'sound') {
      const se = sounds.get((h.blockAt(x, y) ?? -1) & 0x3ff)
      await h.frames(MAT_NOTE_DELAY)
      if (se !== undefined && h.active()) h.se(se)
    } else if (kind === 'balloon') {
      const base = h.blockAt(x, y)
      if (base === undefined) return
      const se = sounds.get(base & 0x3ff)
      let t = 0
      for (const s of BALLOON_STEPS) {
        await h.frames(s.at - t)
        t = s.at
        if (!h.active()) return
        h.setBlock(x, y, base + s.add)
        if (s.sound && se !== undefined) h.se(se)
      }
    } else if (kind === 'jump') {
      // le joueur saute sur place, et recommence tant qu'il reste sur le tapis ; entre deux sauts il est libre (une direction le fait partir)
      for (let n = 0; ; n++) {
        h.lock(true)
        try {
          for (let f = 1; f <= JUMP_FRAMES && h.active(); f++) {
            h.lift(jumpOffset(f))
            await h.frames(1)
          }
        } finally {
          h.lift(0)
          h.lock(false)
        }
        await h.frames(1)
        if (!h.active() || !shouldJumpAgain(n + 1, h.here?.(x, y) ?? false, false, h.locked?.() ?? true)) break
      }
    } else if (kind === 'glitter') {
      h.sparkle?.(x, y, GLITTER_FRAMES)
      await h.frames(GLITTER_BELL_AT)
      if (h.active()) h.se(GLITTER_SE)
    } else if (kind === 'door') {
      const plan = doorBreak(h.facing())
      if (!plan) return
      if (plan.delay > 0) await h.frames(plan.delay)
      if (!h.active()) return
      h.se(DOOR_SE)
      h.setBlock(x, y, DOOR_OPEN_BOTTOM)
      h.setBlock(x, y - 1, DOOR_OPEN_TOP)
    } else if (kind === 'spin') {
      const was = h.facing()
      h.lock(true)
      try {
        for (let f = 0; f < SPIN_FRAMES && h.active(); f++) {
          if (f % 4 === 0) h.pose(spinDirection(f))
          await h.frames(1)
        }
      } finally {
        h.pose(was)
        h.lock(false)
      }
    }
  } catch {
    h.lift(0)
    h.lock(false)
  }
}

// Ornement de sable écroulé par A (le joueur est retenu le temps de l'écroulement).
export async function runSandOrnament(x: number, y: number, h: MatHost): Promise<void> {
  try {
    h.lock(true)
    h.se(SAND_SE)
    let t = 0
    for (const e of sandCollapse((h.blockAt(x, y - 1) ?? -1) & 0x3ff)) {
      if (e.at > t) {
        await h.frames(e.at - t)
        t = e.at
      }
      if (h.active()) h.setBlock(x, y + e.dy, e.id, e.wall)
    }
  } catch {
    // jamais bloqué
  } finally {
    h.lock(false)
  }
}

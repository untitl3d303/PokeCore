// Écran de combat de Blanc 2, le reste : Balls d'équipe, tableau de montée de niveau et fenêtre de talent.
import { blit, canvas, textW, write, type Img } from './dsImg'
import { stamp, type UnysKit } from './unysMenus'

// ---------------------------------------------------------------- Balls d'équipe et montée de niveau

const BALL_AT = [
  { ball: [166, 112], frame: [184, 120], step: 15 },
  { ball: [90, 40], frame: [56, 48], step: -15 }
] as const

/** Le résumé d'équipe d'un camp sur l'écran du haut (256x192). `offsets` : glissade de chaque Ball. */
export function unysTray(kit: UnysKit, foe: boolean, balls: (0 | 1 | 2 | 3)[], offsets: number[], bar: number): Img {
  const b = kit.art.battle.balls
  const p = BALL_AT[foe ? 1 : 0]
  const out = canvas(256, 192)
  const dir = foe ? -1 : 1
  stamp(out, foe ? b.foeFrame : b.playerFrame, p.frame[0] + dir * bar, p.frame[1])
  balls.forEach((state, i) => blit(out, (foe ? b.foe : b.player)[state], p.ball[0] + p.step * i + b.cell.x + dir * (offsets[i] ?? 0), p.ball[1] + b.cell.y))
  return out
}

export const UNYS_LEVEL_BOX = { x: 160, y: 32 } as const

/** Tableau de montée de niveau : les gains, puis les totaux. */
export function unysLevelBox(kit: UnysKit, labels: string[], before: number[], after: number[], totals: boolean): Img {
  const out = canvas(96, 112)
  blit(out, kit.art.battle.levelBox, 0, 0)
  labels.forEach((label, i) => {
    const y = 8 + i * 16
    write(out, kit.font, label, 8, y, kit.art.battle.levelText)
    const v = totals ? String(after[i]) : `+${after[i] - before[i]}`
    write(out, kit.font, v, 88 - textW(kit.font, v), y, kit.art.battle.levelText)
  })
  return out
}

/** Fenêtre de talent : deux lignes (la première à gauche, la seconde à droite), aux places du jeu. */
export function unysAbility(kit: UnysKit, foe: boolean, ability: string, mon: string): Img {
  const { ability: wins, texts, fonts } = kit.art.battle
  const win = wins[foe ? 1 : 0]
  const out = canvas(144, 32)
  blit(out, win.panel, 0, 0)
  const [first, second = ''] = texts.abilityOf.map((l) => l.replace('{0}', ability).replace('{1}', mon))
  const w0 = textW(fonts.small, first)
  const w1 = textW(fonts.small, second)
  let end = w0 + 8
  let x2 = 132 - w1
  if (end - x2 < 12) {
    const shift = 12 - (end - x2)
    end += shift >> 1
    x2 -= shift - (shift >> 1)
  }
  write(out, fonts.small, first, Math.max(0, end - w0), 7, win.ink)
  write(out, fonts.small, second, Math.max(0, x2), 18, win.ink)
  return out
}

// Récit d'un tour de l'épreuve des capacités : les évènements des règles deviennent des moments avec leur
// message de la ROM.
import type { ActingChoice, ActingEvent, ActingState } from '@shared/sinnohContestActing'
import type { ShowStep } from '@shared/sinnohContestShow'
import { fillPages, type ContestTexts, type Holes } from './nds/gen4/gen4ContestTexts'

export interface StepNames { mons: string[]; judges: string[]; moves: string[] } // moves : attaque de chacun ce tour

/** Catégorie -> phrase d'annonce de l'épreuve. */
export const INTRO_LINE = [40, 39, 35, 37, 38]

export function say(text: string | undefined, holes: Holes, extra: Omit<ShowStep, 'text'> = {}): ShowStep[] {
  const pages = fillPages(text, holes)
  if (!pages.length) return extra.who === undefined && extra.judge === undefined ? [] : [{ ...extra, text: '' }]
  return pages.map((page, i) => (i ? { text: page, who: extra.who, judge: extra.judge } : { ...extra, text: page }))
}

// Phrase de chaque effet (rang dans la banque des effets) ; `same` : autres sur le même juge ; `pos` : place.
function effectLine(effect: number, hearts: number, same: number, pos: number): number | null {
  if (effect === 3) return 4 + same
  if (effect === 11) return hearts > 0 ? 18 : null
  if (effect === 21) return 28 + pos
  const lines: Record<number, number> = { 1: 0, 2: 2, 4: 8, 6: 9, 7: 12, 8: 13, 9: 14, 10: 17, 12: 19, 13: 20, 14: 21, 15: 22, 16: 23, 17: 24, 18: 25, 19: 26, 20: 27, 22: 32, 23: 33 }
  return lines[effect] ?? null
}

export function turnSteps(texts: ContestTexts, names: StepNames, before: ActingState, choices: ActingChoice[], events: ActingEvent[], after: ActingState): ShowStep[] {
  const out: ShowStep[] = []
  const holes = (who: number, num: number[] = []): Holes => ({
    mon: [names.mons[who], names.mons[before.order[before.order.indexOf(who) - 1] ?? who]],
    judge: [names.judges[choices[who].judge], names.judges[choices[who].judge]],
    move: [names.moves[who], names.moves[who], names.moves[who]],
    num
  })
  const judged = new Set<number>()
  for (const e of events) {
    const who = e.who
    const choice = choices[who]
    if (e.kind === 'appeal') {
      out.push(...say(texts.acting[3], holes(who), { who, judge: choice.judge, move: choice.move.type, hearts: e.hearts, se: 'go' }))
    } else if (e.kind === 'effect') {
      const line = effectLine(e.effect, e.hearts, choices.filter((o) => o.judge === choice.judge).length - 1, before.order.indexOf(who))
      const h = holes(who, [e.hearts, e.hearts])
      if (line !== null) out.push(...say(texts.effects[line], h, { who, hearts: e.hearts, se: e.hearts ? 'heart' : undefined }))
      else if (e.hearts) out.push({ text: '', who, hearts: e.hearts, se: 'heart' })
    } else if (e.kind === 'voltage') {
      const up = e.change > 0
      if (e.change) {
        const line = (up ? 11 : 17) + choice.move.type
        out.push(...say(texts.acting[line], holes(who), { who, judge: e.judge, level: e.level, mark: up ? 'up' : 'down', se: up ? 'up' : 'down' }))
      }
      if (e.bonus) out.push(...say(texts.acting[25], holes(who, [e.bonus]), { who, judge: e.judge, level: e.level, mark: 'max', hearts: e.bonus, se: 'max' }))
    } else if (!judged.has(e.judge)) {
      // une phrase par juge : tous ceux qui l'ont choisi ensemble
      judged.add(e.judge)
      const group = before.order.filter((w) => choices[w].judge === e.judge)
      const line = [9, 6, 7, 8][group.length - 1]
      const mon = ['', ...group.map((w) => names.mons[w])]
      const pages = say(texts.acting[line], { mon, judge: [names.judges[e.judge]] }, { judge: e.judge, se: 'judge' })
      out.push(...pages)
      // les cœurs tombent sur chacun
      for (const w of group) if (e.hearts) out.push({ text: pages[pages.length - 1]?.text ?? '', who: w, judge: e.judge, hearts: e.hearts, se: 'heart' })
    }
  }
  out.push(...say(texts.acting[after.turn >= 4 ? 69 : 68], {}, after.turn >= 4 ? { se: 'end' } : {}))
  return out
}

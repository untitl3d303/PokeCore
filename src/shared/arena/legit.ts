// Monstre « légitime » pour l'Arène (règle « légitimes seulement », décision du joueur step 500) :
// capturé dans une vraie partie de n'importe quel mode, SAUF une partie en mode Super Bonbon ;
// jamais touché par le menu dev ; Shiny seulement s'il a été tiré au taux d'origine (1/8192).
import { tr } from '../lang/tr'
import type { StoredMon } from '../mon'
import { NORMAL_SHINY } from '../rules'
import { verifyChain } from '../trust'

// Ce qu'on sait de la partie où le monstre se trouve (absent : monstre du PC général).
export interface LegitContext {
  saveOdds?: number // taux de Shiny actuel de la partie : juge les Shiny d'avant le step 501 (taux non noté)
  saveCandy?: boolean // partie en mode Super Bonbon
  saveTainted?: boolean // partie touchée par une triche ou un outil de debug
}

// Raisons courtes pour lesquelles le monstre n'est pas légitime (vide = légitime).
export function legitProblems(mon: StoredMon, ctx: LegitContext = {}): string[] {
  const why: string[] = []
  const dev = mon.illegit || ctx.saveTainted || mon.trust?.log[0]?.data === 'dev'
  if (dev) why.push(tr('touché par le menu dev', 'touched by the dev menu'))
  else if (mon.trust && !verifyChain(mon.uid, mon.trust)) why.push(tr('journal de vie modifié', 'life log altered'))
  if (mon.candyMode || ctx.saveCandy) why.push(tr('mode Super Bonbon', 'Rare Candy mode'))
  if (mon.shiny) {
    const odds = mon.shinyOdds ?? ctx.saveOdds ?? NORMAL_SHINY
    if (odds !== NORMAL_SHINY) why.push(tr(`Shiny à taux modifié (1/${odds})`, `Shiny at a custom rate (1/${odds})`))
  }
  return why
}

export const isLegit = (mon: StoredMon, ctx: LegitContext = {}): boolean => legitProblems(mon, ctx).length === 0

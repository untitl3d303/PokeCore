// Concours (Émeraude) côté jeu : ce que le script du Hall de Nénucrique demande à l'application (choix du monstre, concours, résultats, tableaux)
// et les specials qui passent par le processus principal (état du concours, rubans). Les règles sont dans shared/contestHall et main/contestSpecials.
import { CH, PARTY_NOTHING_CHOSEN, SESSION_SPECIALS, VAR_CONTEST_CATEGORY, VAR_CONTEST_RANK } from '@shared/contestHall'
import type { ContestOutcome } from '@shared/contestShow'
import type { SpecialCtx } from '@shared/scriptVm'

export interface ContestHostDeps {
  silent: boolean
  pickParty: () => Promise<number> // écran Équipe : case choisie, -1 si annulé
  play: (slot: number, category: number, rank: number) => Promise<ContestOutcome | null> // écran du concours
  results: () => Promise<void> // écran des résultats
  painting: (n: number) => Promise<void> // tableau n (0 = artiste, 1-8 Hall, 9-13 Musée)
  monPic: (species: number, form?: number) => void // image du monstre qui entre en salle (0 = la cacher)
}

export const isContestHostSpecial = (id: number): boolean => SESSION_SPECIALS.includes(id) || id === CH.showPic || id === CH.hidePic

// Specials de l'accueil et de la salle : réponse du processus principal appliquée aux variables et aux tampons du script
export async function contestHostSpecial(id: number, ctx: SpecialCtx | undefined, deps: ContestHostDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  if (id === CH.hidePic) {
    deps.monPic(0)
    return 0
  }
  if (id === CH.showPic) {
    const s = await window.api.contestSession()
    const who = s?.names[Math.max(0, Math.min(3, vars[0x8006] ?? 0))]
    if (who?.species) deps.monPic(who.species, who.form)
    return 0
  }
  const r = await window.api.contestSpecial(id, { v8004: vars[0x8004] ?? 0, v8005: vars[0x8005] ?? 0, v8006: vars[0x8006] ?? 0, rank: vars[VAR_CONTEST_RANK] ?? 0, category: vars[VAR_CONTEST_CATEGORY] ?? 0 })
  if (!r) return 0
  if (ctx && r.vars) Object.assign(ctx.vars, r.vars)
  if (ctx && r.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
  return r.result
}

// Commandes de script du concours : renvoient la valeur attendue par le script (case choisie pour 'choose')
export async function contestHostOp(op: 'choose' | 'start' | 'results' | 'painting', arg: number | undefined, deps: ContestHostDeps): Promise<number> {
  if (deps.silent) return op === 'choose' ? PARTY_NOTHING_CHOSEN : 0
  if (op === 'choose') {
    const slot = await deps.pickParty()
    return slot < 0 ? PARTY_NOTHING_CHOSEN : slot
  }
  if (op === 'start') {
    const s = await window.api.contestSession()
    if (!s) return 0
    await window.api.contestOutcome(await deps.play(s.slot, s.category, s.rank))
    return 0
  }
  if (op === 'results') await deps.results()
  else await deps.painting(arg ?? 0)
  return 0
}

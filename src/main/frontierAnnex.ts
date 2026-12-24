// Salles annexes de la Zone de Combat (processus principal) : Maîtres des capacités (nom, indice de la table des donneurs), Salon des records,
// Éleveur de potentiels, Fan des séries, Fille des natures, Parieur (textes). Textes, attaques et variables
// sont lus dans la ROM (gbaAnnex.ts) ; les séries viennent de save.tent.
import type { SpecialResult } from '@shared/daycare'
import {
  AN_BP_SHOW, AN_BP_UPDATE, AN_GAMBLER_GO, AN_GAMBLER_LOOK, AN_INFO, AN_IV_RATER, AN_MANIAC, AN_MAP_NAME, AN_NATURE, AN_RANK_SCROLL, AN_RANK_SHOW, AN_TUTOR_INDEX, AN_TUTOR_NAME,
  ivBuffer, maniacLine, maniacStreak, playerRecord, rankPage, type AnnexData
} from '@shared/frontierAnnex'
import { towerOf } from '@shared/frontier'
import { extractAnnex } from './gbaAnnex'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { GEN3_NATURES } from './daycare'
import { activeReader } from './romSpecials'
import { activeRomPath } from './romStore'
import { loadSave } from './saveStore'

let memo: { path: string; data: AnnexData | null } | null = null
export async function annexData(): Promise<AnnexData | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (memo?.path !== path) {
    const r = await activeReader()
    memo = { path, data: r ? extractAnnex(r) : null }
  }
  return memo.data
}

// Variables de script que l'hôte doit passer (clés de `vals`) et tables dont il a besoin, pour mettre à jour l'état du pari en fin de défi
export interface AnnexInfo { vars: number[]; gambler: AnnexData['gambler']['vars']; challenges: number[] }
export function annexInfo(d: AnnexData): AnnexInfo {
  const g = d.gambler
  return { vars: [d.tutor.idVar, d.tutor.selVar, d.maniac.facilityVar, g.vars.challenge, g.vars.set, g.vars.mode, g.vars.facility, g.vars.state], gambler: g.vars, challenges: g.challenges }
}

async function moveName(num: number): Promise<string> {
  const names = await loadGameNames()
  return names?.moves[num] || gameDex.moves.all().find((m) => m.num === num)?.name || ''
}

// v = VAR_0x8004, 0x8005, 0x8006 ; vals = variables de script demandées par annexInfo
export async function annexSpecial(id: number, v: number[], vals: Record<number, number> = {}): Promise<SpecialResult | null> {
  const d = await annexData()
  if (!d) return null
  if (id === AN_INFO) return { result: 1, str: { 0: JSON.stringify(annexInfo(d)) } }
  const save = await loadSave()
  const out: SpecialResult = { result: 0, vars: {}, str: {} }
  if (id === AN_BP_SHOW || id === AN_BP_UPDATE) {
    out.str = { 0: `${save.tent ? towerOf(save.tent).bp : 0} ${d.bpUnit}`.trim() }
    return out
  }
  if (id === AN_MAP_NAME) {
    // étage en cours du défi (7 = sommet)
    if (save.tent?.facility === 'fpyramid') out.str = { 0: d.floors[Math.min(7, Math.max(0, save.tent.battleNum))] ?? '' }
    return out
  }
  if (id === AN_TUTOR_NAME) {
    const m = d.tutor.moves[v[1] ? 1 : 0]?.[v[0]]
    out.str = { 0: m ? await moveName(m) : '' }
    return out
  }
  if (id === AN_TUTOR_INDEX) {
    // indice de l'attaque choisie dans la table des donneurs (celle que lit « ChooseMonForMoveTutor »)
    const m = d.tutor.moves[vals[d.tutor.idVar] ? 1 : 0]?.[vals[d.tutor.selVar] ?? 0]
    const i = m ? d.tutor.table.indexOf(m) : -1
    out.vars = { 0x8005: i < 0 ? 0 : i }
    return out
  }
  if (id === AN_RANK_SHOW || id === AN_RANK_SCROLL) {
    const lvl = id === AN_RANK_SCROLL ? 1 : 0
    const p = rankPage(d.hall, v[1], lvl, save.trainerName, playerRecord(save.tent, v[1], lvl), save.tent?.tower?.recordMates?.[lvl])
    out.str = { 0: p.title, 1: p.level, 2: p.rows.map((r) => (r.name ? `${r.rank} ${r.name}  ${r.value}` : r.rank)).join('\n') }
    return out
  }
  if (id === AN_MANIAC) {
    const f = vals[d.maniac.facilityVar] ?? 0
    out.str = { 0: maniacLine(d.maniac, f, maniacStreak(save.tent, f)) }
    return out
  }
  if (id === AN_NATURE) {
    const mon = save.party[v[0] >= 0 && v[0] < save.party.length ? v[0] : 0]
    const n = mon ? Math.max(0, GEN3_NATURES.indexOf(mon.nature.toLowerCase())) : 0
    out.str = { 0: d.nature[n] ?? '' }
    return out
  }
  if (id === AN_GAMBLER_LOOK) {
    const c = (vals[d.gambler.vars.challenge] ?? 0) % d.gambler.looking.length
    out.str = { 0: d.gambler.looking[c] }
    out.vars = { [d.gambler.vars.set]: c } // le défi proposé est celui sur lequel le pari porte
    return out
  }
  if (id === AN_GAMBLER_GO) {
    out.str = { 0: d.gambler.go[(vals[d.gambler.vars.set] ?? 0) % d.gambler.go.length] }
    return out
  }
  if (id === AN_IV_RATER) {
    const mon = save.party[v[0]]
    if (!mon) return out
    const b = ivBuffer(mon.ivs, () => Math.floor(Math.random() * 0x10000))
    out.vars = { 0x8005: b.sum, 0x8006: b.best, 0x8007: b.value }
    return out
  }
  return null
}

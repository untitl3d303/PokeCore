// Émeraude, après la Ligue (hôte du renderer) : énigmes des Régis, météo anormale, menu du ferry, monstre errant.
// La logique est dans shared/regiPuzzles et shared/postLeague ; le processus principal garde l'errant et lit l'équipe.
import { tr } from '@shared/lang/tr'
import type { SpecialCtx } from '@shared/scriptVm'
import {
  abnormalInfo, createAbnormalWeather, EM_ABNORMAL_WEATHER_INFO, EM_CREATE_ABNORMAL_WEATHER, EM_FERRY_MENU, FERRY_EXIT, FERRY_FRONTIER, FERRY_SLATEPORT, ferryChoices,
  FLAG_DEFEATED_GROUDON, FLAG_DEFEATED_KYOGRE, FLAG_MET_SCOTT_SS_TIDAL, FRONTIER_MAP, INIT_ROAMER, POST_LEAGUE_HOST, ROAMER_API, ROAMER_GROUP, SLATEPORT_HARBOR, VAR_ABNORMAL_LOCATION, VAR_ABNORMAL_STEPS
} from '@shared/postLeague'
import { EM_EVENT_DESTINATIONS, eventDestinations } from '@shared/emIslands'
import { VAR_STARTER } from '@shared/roamerKanto'
import { EM_REGICE_PUZZLE, EM_SHAKE_LONG, EM_SHAKE_SHORT, FLAG_REGICE_PUZZLE, fieldMovePuzzle, regiceOpening, regicePuzzleStep, regiceWatching, type PuzzleEffect } from '@shared/regiPuzzles'

const VAR_RESULT = 0x800d

export interface PostLeagueDeps {
  silent: boolean
  menu: (options: string[]) => Promise<number> // choix du joueur, -1 = annulé
  shake: (ms: number, intensity: number) => Promise<void>
  pos: () => { x: number; y: number } | undefined
  map: () => { group: number; index: number } | undefined
  has?: (item: number) => Promise<boolean> // objet dans le Sac (billets du bateau)
}

export const isPostLeagueSpecial = (id: number): boolean => POST_LEAGUE_HOST.includes(id)

// Nom du lieu d'une carte, lu dans la ROM par le processus principal
async function placeName(group: number, index: number): Promise<string> {
  const r = await window.api.daycareSpecial(ROAMER_API.mapName, group, index)
  return r?.str?.[0] ?? ''
}

export async function postLeagueHostSpecial(id: number, ctx: SpecialCtx | undefined, d: PostLeagueDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  const flags = ctx?.flags ?? new Set<number>()
  if (id === EM_SHAKE_LONG || id === EM_SHAKE_SHORT) {
    // DoSealedChamberShakingEffect : l'écran tremble (long : 4 s, court : un instant)
    if (!d.silent) await (id === EM_SHAKE_LONG ? d.shake(4200, 0.004) : d.shake(200, 0.006))
    return 0
  }
  if (id === EM_REGICE_PUZZLE) {
    const p = d.pos()
    const m = d.map()
    if (!p || !m) return 0
    const f = { has: (n: number) => flags.has(n), set: (n: number, on: boolean) => (on ? flags.add(n) : flags.delete(n)) }
    return regicePuzzleStep(m.group, m.index, p.x, p.y, vars, f) ? 1 : 0
  }
  if (id === EM_CREATE_ABNORMAL_WEATHER) {
    vars[VAR_ABNORMAL_LOCATION] = createAbnormalWeather(flags.has(FLAG_DEFEATED_KYOGRE), flags.has(FLAG_DEFEATED_GROUDON))
    vars[VAR_ABNORMAL_STEPS] = 0
    return 0
  }
  if (id === EM_ABNORMAL_WEATHER_INFO) {
    // {STR_VAR_1} = la route touchée ; VRAI = temps de Kyogre (pluie), FAUX = Groudon (soleil)
    const info = abnormalInfo(vars[VAR_ABNORMAL_LOCATION] ?? 0)
    if (!info || !ctx) return 0
    ctx.buffers[0] = await placeName(ROAMER_GROUP, info.map)
    return info.kyogre ? 1 : 0
  }
  if (id === EM_FERRY_MENU) {
    // S.S. Marée : Poivressel, Zone de Combat (si le joueur y a rencontré Scott et que la carte est là), îles selon les billets, quitter.
    // VAR_0x8004 = 1 (première présentation de plusieurs billets) : seulement les îles pas encore montrées.
    const firstTime = vars[0x8004] === 1
    const owned = new Set<number>()
    for (const e of EM_EVENT_DESTINATIONS) if (!d.silent && (await d.has?.(e.item))) owned.add(e.item)
    const islands = eventDestinations(firstTime, (item) => owned.has(item), flags)
    const front = await placeName(FRONTIER_MAP.group, FRONTIER_MAP.index)
    const base = firstTime ? [] : ferryChoices(flags.has(FLAG_MET_SCOTT_SS_TIDAL)).filter((c) => c !== FERRY_EXIT && (c !== FERRY_FRONTIER || front !== ''))
    const choices = [...base, ...islands.map((e) => e.choice), FERRY_EXIT]
    const labels: Record<number, string> = { [FERRY_SLATEPORT]: await placeName(SLATEPORT_HARBOR.group, SLATEPORT_HARBOR.index), [FERRY_FRONTIER]: front, [FERRY_EXIT]: tr('Quitter', 'Exit') }
    for (const e of islands) labels[e.choice] = await placeName(e.map.group, e.map.map)
    const i = d.silent ? -1 : await d.menu(choices.map((c) => labels[c]))
    vars[VAR_RESULT] = i < 0 ? FERRY_EXIT : choices[i]
    return vars[VAR_RESULT]
  }
  // Wailord / Relicanth, dex de Hoenn, InitRoamer : processus principal
  // InitRoamer : Kanto a besoin du starter choisi (Émeraude ne lit que VAR_0x8004)
  const r = await window.api.daycareSpecial(id, vars[0x8004] ?? 0, vars[id === INIT_ROAMER ? VAR_STARTER : 0x8005] ?? 0)
  return r?.result ?? 0
}

// --- Énigmes : attaque utilisée depuis l'écran Équipe ---
export function puzzleFor(move: string, here: { group: number; index: number }, pos: { x: number; y: number }, flags: readonly number[]): PuzzleEffect | null {
  return fieldMovePuzzle(move, here.group, here.index, pos.x, pos.y, (f) => flags.includes(f))
}
// À chaque pas : le tour de la Grotte de l'Île est-il fini ? (mur ouvert si oui)
export function regiceWatchOn(here: { group: number; index: number }, flags: readonly number[]): boolean {
  return regiceWatching(here.group, here.index, (f) => flags.includes(f))
}
export function regiceStepOpens(here: { group: number; index: number }, x: number, y: number, state: { flags: number[]; vars: Record<number, number> }): PuzzleEffect | null {
  const f = { has: (n: number) => state.flags.includes(n), set: (n: number, on: boolean) => { state.flags = state.flags.filter((v) => v !== n); if (on) state.flags.push(n) } }
  return regicePuzzleStep(here.group, here.index, x, y, state.vars, f) ? regiceOpening() : null
}
export const regiceDone = FLAG_REGICE_PUZZLE

// --- Monstre errant ---
export async function roamerEncounter(group: number, index: number): Promise<{ species: number; level: number } | null> {
  const r = await window.api.daycareSpecial(ROAMER_API.encounter, group, index)
  return r?.result ? { species: r.result, level: Number(r.str?.[0]) || 40 } : null
}
export async function roamerMoved(group: number, index: number, warped = false): Promise<void> {
  await window.api.daycareSpecial(ROAMER_API.move, group, warped ? index | 0x100 : index)
}
/** Rend la variable de script à écrire (Johto : créature prise ou vaincue), sinon null. */
export async function roamerResult(outcome: number): Promise<{ id: number; value: number } | null> {
  const r = await window.api.daycareSpecial(ROAMER_API.result, outcome, 0)
  return r?.result && r.str?.[0] ? { id: r.result, value: Number(r.str[0]) } : null
}

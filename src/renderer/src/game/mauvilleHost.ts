// Specials de Lavandia et de la Route 110 (Émeraude) côté hôte : vélos (Course / Cross), défi de la Piste Cyclable,
// barrières de l'arène de Voltère (fonctions de la ROM exécutées par le processus principal sur la grille du moment),
// vieil homme du Centre (barde), salle de jeux (chance des machines à sous, roulette).
import { avatarBikeValue } from '@shared/bike'
import {
  CYCLING_SPECIALS, EM_BARD_SONG_CHANGED, EM_CURRENT_MAUVILLE_MAN, EM_CYCLING_BEGIN, EM_CYCLING_FINISH, EM_CYCLING_RECORD,
  EM_CYCLING_STATE, EM_PLAY_BARD_SONG, EM_PLAY_ROULETTE, EM_SLOT_MACHINE_ID, EM_SWAP_REGISTERED_BIKE, GET_PLAYER_AVATAR_BIKE, MAUVILLE_GYM_SPECIALS
} from '@shared/mauville'
import { bikeKind, endCyclingChallenge, startCyclingChallenge } from './bikeState'

const VAR_RESULT = 0x800d

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
}

export interface MauvilleHost {
  grid: () => { width: number; height: number; blocks: number[] } | null // blocs de la carte du moment (setmetatile compris)
  setMetatile: (x: number, y: number, id: number, imp: boolean) => void // comme la commande setmetatile (en silence : différé)
  from: () => { group: number; index: number } | null // carte d'où l'on vient (dernier passage)
  roulette: (vars: number) => Promise<boolean> // écran de la roulette (VAR_0x8004 = table et tarif) ; vrai : moins que la mise minimale à la sortie
}

const HANDLED = [...CYCLING_SPECIALS, ...MAUVILLE_GYM_SPECIALS, EM_CURRENT_MAUVILLE_MAN, EM_BARD_SONG_CHANGED, EM_PLAY_BARD_SONG, EM_SLOT_MACHINE_ID, EM_PLAY_ROULETTE]
export const isMauvilleSpecial = (id: number): boolean => HANDLED.includes(id)

// Record de la Piste Cyclable : {STR_VAR_1} chocs, {STR_VAR_2} temps, note dans VAR_RESULT (textes de la ROM).
async function cyclingText(ctx: Ctx | undefined, frames: number, collisions: number): Promise<{ vars: [number, number, number] } | null> {
  const r = await window.api.cyclingResults(frames, collisions)
  if (!r) return null
  if (ctx) {
    ctx.buffers[0] = r.str1
    ctx.buffers[1] = r.str2
    ctx.vars[VAR_RESULT] = r.result
  }
  return { vars: r.vars }
}

export async function mauvilleHostSpecial(id: number, ctx: Ctx | undefined, host: MauvilleHost): Promise<number> {
  const vars = ctx?.vars ?? {}
  const result = (v: number): number => {
    if (ctx) ctx.vars[VAR_RESULT] = v
    return v
  }
  if (id === GET_PLAYER_AVATAR_BIKE) return avatarBikeValue(bikeKind()) // specialvar : 0 à pied, 1 Cross, 2 Course
  if (id === EM_SWAP_REGISTERED_BIKE) {
    // objet enregistré (SELECT) et raccourcis : le vélo rendu prend la place de l'ancien (processus principal)
    await window.api.daycareSpecial(id, 0, 0)
    return 0
  }
  if (id === EM_CYCLING_STATE) {
    const from = host.from()
    const changed = from && ctx ? await window.api.cyclingRoadState(from, ctx.vars) : null
    if (ctx && changed) Object.assign(ctx.vars, changed)
    return 0
  }
  if (id === EM_CYCLING_BEGIN) {
    startCyclingChallenge()
    return 0
  }
  if (id === EM_CYCLING_FINISH) {
    // FinishCyclingRoadChallenge : note + textes, puis record gardé si meilleur temps (RecordCyclingRoadResults)
    // pas de défi en cours (carte changée) : le jeu compte depuis le démarrage -> « plus d'une minute »
    const run = endCyclingChallenge() ?? { frames: 60 * 60 * 60, collisions: 0 }
    const r = await cyclingText(ctx, run.frames, run.collisions)
    if (r && ctx) {
      const [lo, hi, coll] = r.vars
      const best = (vars[lo] ?? 0) + (vars[hi] ?? 0) * 0x10000
      if (best === 0 || best > run.frames) {
        ctx.vars[lo] = run.frames & 0xffff
        ctx.vars[hi] = (run.frames >>> 16) & 0xffff
        ctx.vars[coll] = run.collisions
      }
    }
    return ctx?.vars[VAR_RESULT] ?? 0
  }
  if (id === EM_CYCLING_RECORD) {
    // panneau du record : FALSE s'il n'y en a pas ; les numéros des variables viennent de la ROM (1er appel à vide)
    const probe = await window.api.cyclingResults(0, 0)
    if (!probe) return 0
    const [lo, hi, coll] = probe.vars
    const best = (vars[lo] ?? 0) + (vars[hi] ?? 0) * 0x10000
    if (best === 0) return 0
    await cyclingText(ctx, best, vars[coll] ?? 0)
    return 1
  }
  if (MAUVILLE_GYM_SPECIALS.includes(id)) {
    const g = host.grid()
    if (!g) return 0
    const sets = (await window.api.gridSpecial(id, g, vars[0x8004] ?? 0)) ?? []
    for (const s of sets) host.setMetatile(s.x, s.y, s.id, s.imp)
    return 0
  }
  if (id === EM_CURRENT_MAUVILLE_MAN) return result(0) // le barde
  if (id === EM_BARD_SONG_CHANGED) return result(0)
  // GetSlotMachineId : chance de la machine VAR_0x8004 (tables de la ROM + tendance de Myokara), lue par playslotmachine
  if (id === EM_SLOT_MACHINE_ID) return result(await window.api.slotLuck(vars[0x8004] ?? 0))
  // PlayRoulette : entrée (mise minimale, OUI / NON), jeu, sortie ; la console laisse VAR_0x8004 = 1 si les jetons ne suffisent plus
  if (id === EM_PLAY_ROULETTE) {
    const broke = await host.roulette(vars[0x8004] ?? 0)
    if (ctx) ctx.vars[0x8004] = broke ? 1 : 0
    return 0
  }
  return 0 // PlayBardSong : plus tard, le script continue
}

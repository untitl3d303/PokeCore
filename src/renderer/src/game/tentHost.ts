// Specials de la Tente de combat de Poivressel côté hôte : écrans (location, échange), combat, sauvegarde, « quitter » ;
// le reste (état du défi, dresseur tiré, récompense) est traité par le processus principal (src/main/battleTent.ts).
import {
  EM_CHOOSE_PARTY, EM_FRONTIER_UTIL, EM_SAVE_GAME, EM_SLATEPORT_TENT, EM_SPECIAL_TRAINER_BATTLE, FRONTIER_SOFT_RESET, PARTY, SPECIAL_BATTLE_FACTORY,
  SPECIAL_BATTLE_ARENA, SPECIAL_BATTLE_PALACE, TENT_SELECT, TENT_SPECIALS, TENT_SWAP
} from '@shared/battleTent'
import type { SaveLocation } from '@shared/mon'

const VAR_RESULT = 0x800d

export interface TentHost {
  silent: boolean
  here: () => SaveLocation | null
  save: () => Promise<unknown> // sauvegarde à l'endroit du joueur (Common_EventScript_SaveGame)
  screen: (mode: 'rent' | 'swap') => Promise<boolean> // true = location faite / échange fait
  pickParty: (size: number) => Promise<number[] | null> // Vergazon : choisir `size` monstres de l'équipe (null = annulé)
  battle: () => Promise<boolean> // true = gagné
  quit: () => void // DoSoftReset : retour au lanceur (le défi en pause reprend à l'accueil)
}

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
}

export const isTentSpecial = (id: number): boolean => TENT_SPECIALS.includes(id) || id === EM_SAVE_GAME

export async function tentHostSpecial(id: number, ctx: Ctx | undefined, host: TentHost): Promise<number> {
  const vars = ctx?.vars ?? {}
  const v4 = vars[0x8004] ?? 0
  const result = (v: number): number => {
    if (ctx) ctx.vars[VAR_RESULT] = v
    return v
  }
  if (id === EM_SAVE_GAME) {
    if (!host.silent) await host.save()
    return result(1)
  }
  if (id === EM_SLATEPORT_TENT && (v4 === TENT_SELECT || v4 === TENT_SWAP)) {
    const done = host.silent ? false : await host.screen(v4 === TENT_SELECT ? 'rent' : 'swap')
    return v4 === TENT_SWAP ? result(done ? 0 : 1) : 0 // échange : VAR_RESULT = 1 si rien n'a été échangé
  }
  if (id === EM_CHOOSE_PARTY) {
    // ChoosePartyForBattleFrontier : VAR_RESULT = 1 si les monstres sont choisis (et admis ensemble), 0 si annulé
    const slots = host.silent ? null : await host.pickParty(vars[0x8005] || PARTY)
    return result(slots && (await window.api.tentPick('own', slots)) ? 1 : 0)
  }
  if (id === EM_SPECIAL_TRAINER_BATTLE) {
    // résultat du combat dans VAR_RESULT comme gBattleOutcome : 1 gagné, 2 perdu
    if ((v4 !== SPECIAL_BATTLE_FACTORY && v4 !== SPECIAL_BATTLE_PALACE && v4 !== SPECIAL_BATTLE_ARENA) || host.silent) return result(2)
    return result((await host.battle()) ? 1 : 2)
  }
  if (id === EM_FRONTIER_UTIL && v4 === FRONTIER_SOFT_RESET) {
    if (!host.silent) host.quit()
    return 0
  }
  const r = await window.api.tentSpecial(id, [v4, vars[0x8005] ?? 0, vars[0x8006] ?? 0], host.here())
  if (ctx && r?.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
  if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
  return r?.result ?? 0
}

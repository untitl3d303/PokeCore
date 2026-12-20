// Specials de la Tente de combat de Poivressel côté hôte : écrans (location, échange), combat, sauvegarde, « quitter » ;
// le reste (état du défi, dresseur tiré, récompense) est traité par le processus principal (src/main/battleTent.ts).
import {
  EM_BATTLE_FACTORY, EM_BATTLE_TOWER, EM_CHOOSE_PARTY, EM_FRONTIER_UTIL, EM_SAVE_GAME, EM_SLATEPORT_TENT, EM_SPECIAL_TRAINER_BATTLE, FRONTIER_SOFT_RESET, PARTY, SPECIAL_BATTLE_FACTORY,
  SPECIAL_BATTLE_ARENA, SPECIAL_BATTLE_PALACE, TENT_SELECT, TENT_SPECIALS, TENT_SWAP
} from '@shared/battleTent'
import { EM_CHOOSE_HALF, SPECIAL_BATTLE_STEVEN, SPECIAL_WHITE_OUT, STEVEN_SPECIALS } from '@shared/stevenBattle'
import type { SaveLocation } from '@shared/mon'
import { HALL_SPECIALS } from '@shared/frontierHalls'
import { EM_BATTLE_PIKE, PK, SPECIAL_BATTLE_PIKE_DOUBLE, SPECIAL_BATTLE_PIKE_SINGLE } from '@shared/frontierPike'
import { APPRENTICE_SET_GFX, EM_APPRENTICE, FRONTIER_SPECIALS, FIELD_OUTCOME, FLAG_HIDE_APPRENTICE, SET_DATA, SPECIAL_BATTLE_TOWER, VAR_FRONTIER_BATTLE_MODE, VAR_FRONTIER_FACILITY, packArg, symbolFlag } from '@shared/frontier'

const VAR_RESULT = 0x800d

export interface TentHost {
  silent: boolean
  here: () => SaveLocation | null
  save: () => Promise<unknown> // sauvegarde à l'endroit du joueur (Common_EventScript_SaveGame)
  screen: (mode: 'rent' | 'swap') => Promise<boolean> // true = location faite / échange fait
  pickParty: (size: number) => Promise<number[] | null> // Vergazon : choisir `size` monstres de l'équipe (null = annulé)
  battle: () => Promise<boolean> // true = gagné
  stevenBattle: () => Promise<boolean> // combat multi avec Pierre (Algatia) : true = gagné
  whiteOut: () => Promise<void> // SetCB2WhiteOut : perdu, retour au Centre (ne rend jamais la main au script)
  quit: () => void // DoSoftReset : retour au lanceur (le défi en pause reprend à l'accueil)
  say?: (text: string) => Promise<void> // message du jeu (défi pas encore possible)
  flash?: () => Promise<void> // Fosse : éclair d'écran quand un monstre inflige un statut
}

const FRONTIER_UTIL_SYMBOLS = 12 // CallFrontierUtilFunc : nombre de symboles de l'installation
const FRONTIER_UTIL_GIVE_SYMBOL = 13
const NOT_YET = ['Ce défi (en équipe ou en réseau) n\'est pas encore possible ici : choisis le combat simple ou double.', 'This challenge (partner or link) is not available yet: choose singles or doubles.']
const symbolsOf = (ctx: Ctx | undefined, facility: number): number => (ctx?.flags?.has(symbolFlag(facility, false)) ? 1 : 0) + (ctx?.flags?.has(symbolFlag(facility, true)) ? 1 : 0)

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
  flags?: Set<number>
}

export const isTentSpecial = (id: number): boolean => TENT_SPECIALS.includes(id) || FRONTIER_SPECIALS.includes(id) || HALL_SPECIALS.includes(id) || id === EM_SAVE_GAME || STEVEN_SPECIALS.includes(id)

export async function tentHostSpecial(id: number, ctx: Ctx | undefined, host: TentHost): Promise<number> {
  const vars = ctx?.vars ?? {}
  const v4 = vars[0x8004] ?? 0
  const result = (v: number): number => {
    if (ctx) ctx.vars[VAR_RESULT] = v
    return v
  }
  const mode = vars[VAR_FRONTIER_BATTLE_MODE] ?? 0
  const facility = vars[VAR_FRONTIER_FACILITY] ?? 0
  if (id === EM_FRONTIER_UTIL && v4 === FRONTIER_UTIL_SYMBOLS) return result(symbolsOf(ctx, facility)) // GetPlayerSymbolCountForFacility
  if (id === EM_FRONTIER_UTIL && v4 === FRONTIER_UTIL_GIVE_SYMBOL) {
    // GiveFacilitySymbol : argent d'abord, puis or
    ctx?.flags?.add(symbolFlag(facility, symbolsOf(ctx, facility) > 0))
    return 0
  }
  if (id === EM_APPRENTICE) {
    // CallApprenticeFunction : pas d'apprenti chez nous, le hall le recache juste après l'avoir montré
    if (v4 === APPRENTICE_SET_GFX) ctx?.flags?.add(FLAG_HIDE_APPRENTICE)
    return result(0)
  }
  if (id === EM_SAVE_GAME) {
    if (!host.silent) await host.save()
    return result(1)
  }
  if ((id === EM_SLATEPORT_TENT || id === EM_BATTLE_FACTORY) && (v4 === TENT_SELECT || v4 === TENT_SWAP)) {
    const done = host.silent ? false : await host.screen(v4 === TENT_SELECT ? 'rent' : 'swap')
    return v4 === TENT_SWAP ? result(done ? 0 : 1) : 0 // échange : VAR_RESULT = 1 si rien n'a été échangé
  }
  if (id === SPECIAL_WHITE_OUT) {
    if (host.silent) return result(0)
    await host.whiteOut()
    return new Promise<number>(() => undefined) // la carte change : le script ne reprend pas (comme le jeu)
  }
  if (id === EM_CHOOSE_HALF) {
    // ChooseHalfPartyForBattle : VAR_RESULT = 1 si les monstres sont choisis, 0 si annulé
    const size = host.silent ? 0 : ((await window.api.tentSpecial(id, [0, 0, 0], null))?.result ?? 0)
    const slots = size > 0 ? await host.pickParty(size) : null
    const ok = slots ? (await window.api.tentSpecial(id, [slots[0] + 1, (slots[1] ?? -1) + 1, (slots[2] ?? -1) + 1], null))?.result : 0
    return result(ok ? 1 : 0)
  }
  if (id === EM_SPECIAL_TRAINER_BATTLE && v4 === SPECIAL_BATTLE_STEVEN) {
    if (host.silent || !(await window.api.tentSpecial(id, [v4, 0, 0], null))?.result) return result(2)
    return result((await host.stevenBattle()) ? 1 : 2)
  }
  if (id === EM_CHOOSE_PARTY) {
    // ChoosePartyForBattleFrontier : VAR_RESULT = 1 si les monstres sont choisis (et admis ensemble), 0 si annulé
    if (!host.silent && mode >= 2) {
      await host.say?.(NOT_YET[navigator.language.startsWith('fr') ? 0 : 1]) // multi et réseau : refus propre
      return result(0)
    }
    const slots = host.silent ? null : await host.pickParty(vars[0x8005] || PARTY)
    return result(slots && (await window.api.tentPick('own', slots)) ? 1 : 0)
  }
  if (id === EM_SPECIAL_TRAINER_BATTLE) {
    // résultat du combat dans VAR_RESULT comme gBattleOutcome : 1 gagné, 2 perdu
    if ((v4 !== SPECIAL_BATTLE_FACTORY && v4 !== SPECIAL_BATTLE_PALACE && v4 !== SPECIAL_BATTLE_ARENA && v4 !== SPECIAL_BATTLE_TOWER && v4 !== SPECIAL_BATTLE_PIKE_SINGLE && v4 !== SPECIAL_BATTLE_PIKE_DOUBLE) || host.silent) return result(2)
    const won = await host.battle()
    if (v4 === SPECIAL_BATTLE_TOWER) await window.api.tentSpecial(EM_FRONTIER_UTIL, [SET_DATA, FIELD_OUTCOME, won ? 1 : 2], null) // frontier_get BATTLE_OUTCOME
    return result(won ? 1 : 2)
  }
  if (id === EM_FRONTIER_UTIL && v4 === FRONTIER_SOFT_RESET) {
    if (!host.silent) host.quit()
    return 0
  }
  const packed = id === EM_FRONTIER_UTIL || id === EM_BATTLE_TOWER || HALL_SPECIALS.includes(id) ? packArg(v4, mode, facility, symbolsOf(ctx, facility)) : v4
  const door = id === EM_BATTLE_PIKE && (v4 === PK.SET_ROOM_TYPE || v4 === PK.HEAL_BEFORE_QUEEN) // la porte choisie (VAR_0x8007) prend la place de VAR_0x8006
  const r = await window.api.tentSpecial(id, [packed, vars[0x8005] ?? 0, (door ? vars[0x8007] : vars[0x8006]) ?? 0], host.here())
  if (id === EM_BATTLE_PIKE && v4 === PK.FLASH && !host.silent) await host.flash?.()
  if (ctx && r?.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
  if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
  return r?.result ?? 0
}

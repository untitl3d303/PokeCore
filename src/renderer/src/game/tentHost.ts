// Specials de la Tente de combat de Poivressel côté hôte : écrans (location, échange), combat, sauvegarde, « quitter » ;
// le reste (état du défi, dresseur tiré, récompense) est traité par le processus principal (src/main/battleTent.ts).
import {
  EM_BATTLE_FACTORY, EM_BATTLE_TOWER, EM_CHOOSE_PARTY, EM_FRONTIER_UTIL, EM_SAVE_GAME, EM_SLATEPORT_TENT, EM_SPECIAL_TRAINER_BATTLE, FRONTIER_SOFT_RESET, PARTY, SPECIAL_BATTLE_FACTORY,
  SPECIAL_BATTLE_ARENA, SPECIAL_BATTLE_PALACE, TENT_SELECT, TENT_SPECIALS, TENT_SWAP
} from '@shared/battleTent'
import { EM_CHOOSE_HALF, SPECIAL_BATTLE_STEVEN, SPECIAL_WHITE_OUT, STEVEN_SPECIALS } from '@shared/stevenBattle'
import type { SaveLocation } from '@shared/mon'
import { HALL_SPECIALS } from '@shared/frontierHalls'
import { BP, EM_BATTLE_PYRAMID, EM_PYRAMID_CHOOSE_ITEMS, EM_PYRAMID_HINT, EM_PYRAMID_TOSS_ITEMS, SPECIAL_BATTLE_PYRAMID, pyramidHintIndex } from '@shared/frontierPyramid'
import { EM_BATTLE_PIKE, PK, SPECIAL_BATTLE_PIKE_DOUBLE, SPECIAL_BATTLE_PIKE_SINGLE } from '@shared/frontierPike'
import { APPRENTICE_SET_GFX, EM_APPRENTICE, FRONTIER_SPECIALS, FIELD_OUTCOME, FLAG_HIDE_APPRENTICE, SET_DATA, SPECIAL_BATTLE_TOWER, VAR_FRONTIER_BATTLE_MODE, VAR_FRONTIER_FACILITY, packArg, symbolFlag } from '@shared/frontier'

import { TOWER_PARTNER_MSG } from '@shared/towerMulti'
import { MODE_LINK, SPECIAL_LINKUP, USING_BATTLE_TOWER, EM_LINK_STAND } from '@shared/towerLink'
import type { towerLinkHost } from '../net/towerLinkHub'
import { tr } from '@shared/lang/tr'
import { DOME, DOME_PICK, EM_BATTLE_DOME, EM_DOME_CONFETTI, FACILITY_DOME, SPECIAL_BATTLE_DOME } from '@shared/frontierDome'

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
  show?: (text: string) => Promise<void> // message laissé à l'écran (le script attend la touche) : candidats partenaires
  light?: (radius: number) => void // Pyramide : rayon du cercle de lumière (pixels)
  pick?: (labels: string[]) => Promise<number> // Pyramide : liste (objet à ôter), -1 = annulé
  flash?: () => Promise<void> // Fosse : éclair d'écran quand un monstre inflige un statut
  domeScreen?: (mode: 'info' | 'tree' | 'prev' | 'static' | 'pick') => Promise<boolean> // Dôme : tableau, fiches, 2 monstres sur 3
  confetti?: () => void // Dôme : tournoi gagné
  link?: typeof towerLinkHost // Tour à deux joueurs (net/towerLinkHub)
}

const FRONTIER_UTIL_SYMBOLS = 12 // CallFrontierUtilFunc : nombre de symboles de l'installation
const FRONTIER_UTIL_GIVE_SYMBOL = 13
// Sous-fonctions du Dôme qui ouvrent un écran
const DOME_SCREENS: Record<number, 'info' | 'tree' | 'prev' | 'static'> = { [DOME.OPPONENT_INFO]: 'info', [DOME.TREE]: 'tree', [DOME.PREV_TREE]: 'prev', [DOME.STATIC_TREE]: 'static' }
const symbolsOf = (ctx: Ctx | undefined, facility: number): number => (ctx?.flags?.has(symbolFlag(facility, false)) ? 1 : 0) + (ctx?.flags?.has(symbolFlag(facility, true)) ? 1 : 0)

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
  flags?: Set<number>
}

// Tour à deux : TryBattleLinkup sert aussi au Club Câble, reconnu à VAR_0x8004
export const isTentSpecial = (id: number, vars?: Record<number, number>): boolean => (id === SPECIAL_LINKUP && vars?.[0x8004] === USING_BATTLE_TOWER) || TENT_SPECIALS.includes(id) || FRONTIER_SPECIALS.includes(id) || HALL_SPECIALS.includes(id) || id === EM_SAVE_GAME || id === EM_DOME_CONFETTI || STEVEN_SPECIALS.includes(id)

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
  if (id === EM_DOME_CONFETTI) {
    if (!host.silent) host.confetti?.()
    return 0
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
  if (id === SPECIAL_LINKUP && v4 === USING_BATTLE_TOWER) {
    const r = host.silent ? undefined : await host.link?.ready()
    if (ctx) ctx.vars[0x8005] = r?.n ?? 0 // sélections incompatibles : 0 niveau, 1 ou 2 mêmes monstres
    return result(r?.code ?? 5)
  }
  if (id === EM_LINK_STAND) return result(host.silent ? 2 : ((await host.link?.stand(v4 === 1)) ?? 2))
  if (id === EM_CHOOSE_PARTY) {
    // ChoosePartyForBattleFrontier : VAR_RESULT = 1 si les monstres sont choisis (et admis ensemble), 0 si annulé
    if (mode === MODE_LINK) {
      // à deux joueurs : d'abord l'ami (il accepte ou refuse), puis chacun ses 2 monstres
      const who = host.silent ? 'cancel' : ((await host.link?.choose()) ?? 'alone')
      if (who === 'alone') await host.say?.(tr('Il faut un ami dans ton salon pour ce défi.', 'You need a friend in your room for this challenge.'))
      if (who === 'refused') await host.say?.(tr('Ton ami a refusé.', 'Your friend declined.'))
      if (who !== 'ok') return result(0)
      const slots = await host.pickParty(vars[0x8005] || 2)
      const ok = !!slots && !!(await window.api.tentPick('own', slots))
      if (!ok) host.link?.leave()
      return result(ok ? 1 : 0)
    }
    // Dôme entre deux tours : 2 des 3 monstres du défi, en voyant l'équipe adverse
    if (facility === FACILITY_DOME && vars[0x8005] === DOME_PICK) return result(!host.silent && (await host.domeScreen?.('pick')) ? 1 : 0)
    const slots = host.silent ? null : await host.pickParty(vars[0x8005] || PARTY)
    return result(slots && (await window.api.tentPick('own', slots)) ? 1 : 0)
  }
  if (id === EM_SPECIAL_TRAINER_BATTLE) {
    // résultat du combat dans VAR_RESULT comme gBattleOutcome : 1 gagné, 2 perdu
    if ((v4 !== SPECIAL_BATTLE_FACTORY && v4 !== SPECIAL_BATTLE_PALACE && v4 !== SPECIAL_BATTLE_ARENA && v4 !== SPECIAL_BATTLE_TOWER && v4 !== SPECIAL_BATTLE_PIKE_SINGLE && v4 !== SPECIAL_BATTLE_PIKE_DOUBLE && v4 !== SPECIAL_BATTLE_PYRAMID && v4 !== SPECIAL_BATTLE_DOME) || host.silent) return result(2)
    const won = v4 === SPECIAL_BATTLE_TOWER && mode === MODE_LINK ? !!(await host.link?.battle()) : await host.battle()
    if (v4 === SPECIAL_BATTLE_DOME && !won && (await window.api.domeView())?.tied) return result(3) // double K.O. : la tête de série départage
    if (v4 === SPECIAL_BATTLE_TOWER) await window.api.tentSpecial(EM_FRONTIER_UTIL, [SET_DATA, FIELD_OUTCOME, won ? 1 : 2], null) // frontier_get BATTLE_OUTCOME
    return result(won ? 1 : 2)
  }
  if (id === EM_FRONTIER_UTIL && v4 === FRONTIER_SOFT_RESET) {
    if (!host.silent) host.quit()
    return 0
  }
  if (id === EM_PYRAMID_HINT) return result(pyramidHintIndex(v4)) // GetBattlePyramidHint : (série / 7) % 20
  const packed = id === EM_FRONTIER_UTIL || id === EM_BATTLE_TOWER || HALL_SPECIALS.includes(id) ? packArg(v4, mode, facility, symbolsOf(ctx, facility), vars[0x800f] ?? 0) : v4
  if (id === EM_PYRAMID_TOSS_ITEMS || id === EM_PYRAMID_CHOOSE_ITEMS) {
    // Sac de la Pyramide plein : la liste (8005 = 0), puis le choix (8005 = numéro + 1)
    const list = await window.api.tentSpecial(id, [packed, 0, 0], host.here())
    const i = list?.choose?.labels.length && !host.silent ? ((await host.pick?.(list.choose.labels)) ?? -1) : -1
    if (i >= 0) await window.api.tentSpecial(id, [packed, i + 1, 0], host.here())
    return 0
  }
  const door = id === EM_BATTLE_PIKE && (v4 === PK.SET_ROOM_TYPE || v4 === PK.HEAL_BEFORE_QUEEN) // la porte choisie (VAR_0x8007) prend la place de VAR_0x8006
  const r = await window.api.tentSpecial(id, [packed, vars[0x8005] ?? 0, (door ? vars[0x8007] : vars[0x8006]) ?? 0], host.here())
  if (id === EM_BATTLE_PIKE && v4 === PK.FLASH && !host.silent) await host.flash?.()
  if (id === EM_BATTLE_DOME && DOME_SCREENS[v4] && !host.silent) await host.domeScreen?.(DOME_SCREENS[v4])
  if (r?.light !== undefined) host.light?.(r.light) // aussi au chargement de la carte
  if (id === EM_BATTLE_PYRAMID && v4 === BP.SHOW_HINT && !host.silent && r?.str?.[3]) await host.say?.(r.str[3]) // conseil après le combat
  if (ctx && r?.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
  if (id === EM_BATTLE_TOWER && v4 === TOWER_PARTNER_MSG && r?.str?.[3] && !host.silent) {
    await host.show?.(r.str[3].replace(/\{STR([12])\}/g, (_m, n: string) => r.str![Number(n) - 1] ?? ''))
  }
  if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
  return r?.result ?? 0
}

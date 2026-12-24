// Tour de Combat à deux joueurs (mode « liaison » du jeu) : constantes partagées et demandes entre l'écran et le processus principal.
import type { BattleAction, BattleView } from './battle'
import type { LinkEntry, LinkPlan, LinkReady } from './coop/towerLinkNet'
import { EM_SPECIAL_ONLY } from './specialMap'
import type { StoredMon } from './mon'

export const MODE_LINK = 3 // FRONTIER_MODE_LINK_MULTIS
export const SPECIAL_LINKUP = 28 // TryBattleLinkup (partagé avec le Club Câble : reconnu à VAR_0x8004)
export const USING_BATTLE_TOWER = 9
export const EM_LINK_PLAYER_GFX = EM_SPECIAL_ONLY + 453 // SetBattleTowerLinkPlayerGfx
export const EM_LINK_STAND = EM_SPECIAL_ONLY + 505 // LinkRetireStatusWithBattleTowerPartner
export const LINKUP = { SUCCESS: 1, FAILED: 5, DIFFERENT: 11 } as const
export const STAND = { CONTINUE: 0, BOTH_RETIRE: 1, MATE_RETIRE: 2, I_RETIRE: 3 } as const
export const TURN_LIMIT_MS = 90_000 // un joueur qui ne choisit pas : l'ordinateur joue ce tour à sa place

export type LinkRequest =
  | { op: 'ready' } // mon équipe de défi -> LinkReady | null
  | { op: 'plan'; mate: LinkReady } // autorité : vérifie l'ami et tire les adversaires -> LinkCheck
  | { op: 'link'; plan: LinkPlan; mate: LinkReady; name: string; authority: boolean } // défi accepté des deux côtés -> boolean
  | { op: 'num' } // numéro du combat en cours
  | { op: 'build' } // les 4 équipes, dans l'ordre du simulateur -> StoredMon[][] | null
  | { op: 'start'; g: number; seed: number[]; teams: StoredMon[][]; names: string[]; me: 0 | 2; auto: number[] } // g : numéro de réplique
  | { op: 'relay' } // autorité : envoyer aussi la vue de l'ami (sa réplique s'est décalée)
  | { op: 'localize'; view: BattleView } // invité : vue reçue, traduite avec sa ROM -> BattleView
  | { op: 'awake'; on: boolean } // fenêtre réduite : ne pas ralentir les minuteries pendant le défi
  | { op: 'act'; player: number; action: BattleAction; live: boolean } // live : refusé si ce joueur n'a pas la main
  | { op: 'auto'; players: number[] } // ces joueurs sont joués par l'ordinateur
  | { op: 'stale'; limit: number }
  | { op: 'orphan' } // l'ami a disparu : la série de celui qui reste n'est pas cassée
  | { op: 'stop' }

export type LinkCheck = { ok: true; plan: LinkPlan } | { ok: false; code: number; n: number }
export type LinkUpdate =
  | { kind: 'view'; view: BattleView }
  | { kind: 'log'; entry: LinkEntry }
  | { kind: 'mate'; view: BattleView } // vue de l'ami (après « relay »)
  | { kind: 'mark'; g: number; i: number; h: number; won?: boolean } // empreinte n° i du simulateur ; won : fini, équipe des joueurs gagnante

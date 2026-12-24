// Concours (Émeraude) : les concours joués pour de vrai depuis le Hall de Nénucrique (accueil, salle, résultats, rubans, tableaux).
// Pur : numéros des specials, variables de la ROM, états d'un concours en cours et règles des rubans. Les scripts viennent de la ROM.
import { EM_SPECIAL_ONLY } from './specialMap'
import type { ContestOutcome } from './contestShow'
import { CONTESTANT_COUNT } from './contestTypes'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Specials du Hall (numéros Émeraude de la table gSpecials, vérifiés FR et USA)
export const CH = {
  winnerId: em(79), // GetContestWinnerId : VAR_0x8005 = indice du gagnant
  playerId: em(80), // GetContestPlayerId : VAR_0x8004
  npcLocalId: em(81), // GetNpcContestantLocalId (jamais atteint)
  winnerTrainer: em(82), // BufferContestWinnerTrainerName : {STR3}
  winnerMon: em(83), // BufferContestWinnerMonName : {STR1}
  trainerAndMon: em(84), // BufferContestTrainerAndMonNames : {STR1} dresseur, {STR3} surnom, VAR_0x8004 espèce (concurrent VAR_0x8006)
  conditionRanking: em(85),
  trainerGfx: em(86), // SetContestTrainerGfxIds : images des 3 adversaires (VAR_OBJ_GFX_ID_0 à 2)
  tryEnter: em(87), // TryEnterContestMon : VAR_RESULT = 0 trop bas, 1 même rang, 2 déjà gagné, 3 oeuf, 4 K.O.
  namesAtRank: em(88),
  linkGfx: em(89),
  condition: em(90), // GetContestMonCondition : VAR_0x8004 = points de la 1re manche du concurrent VAR_0x8006
  hasWon: em(91), // HasMonWonThisContestBefore
  giveRibbon: em(92), // GiveMonContestRibbon
  debug: em(93),
  artistRibbon: em(94), // GiveMonArtistRibbon
  gModeLink: em(95),
  readyArtist: em(137), // ShouldReadyContestArtist : VAR_0x8004
  saveMuseum: em(138), // SaveMuseumContestPainting
  hasMuseum: em(139),
  countMuseum: em(140), // CountPlayerMuseumPaintings
  showPainting: em(141),
  hallWarp: em(302), // DoContestHallWarp : change de carte vers la destination de setwarp
  showPic: em(322), // ShowContestEntryMonPic
  hidePic: em(323),
  multiplayerId: em(328), // VAR_RESULT = 4 (pas de lien)
  rand: em(342), // GenerateContestRand : VAR_RESULT = hasard modulo VAR_RESULT
  waitLink: em(435),
  showWireless: em(437),
  hideWireless: em(438),
  isWireless: em(439),
  withRS: em(443),
  clearLink: em(444),
  eModeLink: em(445),
  linkPalettes: em(517),
  wirelessAdapter: em(431), // IsWirelessAdapterConnected
  joinLinkGroup: em(433) // TryJoinLinkGroup
} as const

// Concours en réseau : refusés comme la ROM quand rien n'est branché (LINKUP_FAILED = 5, le script annule proprement)
export const LINKUP_FAILED = 5
export const LINK_REFUSED = [CH.eModeLink, CH.gModeLink, CH.joinLinkGroup]
export const MAX_LINK_PLAYERS = 4

// Specials gérés par le processus principal (état du concours, équipe, sauvegarde)
export const SESSION_SPECIALS: number[] = [
  CH.winnerId, CH.playerId, CH.winnerTrainer, CH.winnerMon, CH.trainerAndMon, CH.trainerGfx, CH.tryEnter, CH.condition, CH.hasWon,
  CH.giveRibbon, CH.artistRibbon, CH.readyArtist, CH.saveMuseum, CH.hasMuseum, CH.countMuseum
]
// Specials sans effet chez nous (le concours en réseau, l'écran de debug, les palettes du lien...) : valeur toute faite
export const LINK_NO_EFFECT: Record<number, string> = {
  [CH.debug]: 'IsContestDebugActive : toujours FALSE dans le jeu',
  [CH.namesAtRank]: 'GetContestantNamesAtRank : jamais appelé par un script (code mort du jeu)',
  [CH.npcLocalId]: 'GetNpcContestantLocalId : jamais appelé par un script (code mort du jeu)',
  [CH.conditionRanking]: 'GetContestMonConditionRanking : jamais appelé par un script (code mort du jeu)',
  [CH.linkGfx]: 'SetLinkContestPlayerGfx : concours en réseau (phase C)',
  [CH.waitLink]: 'LinkContestWaitForConnection : concours en réseau (phase C)',
  [CH.showWireless]: 'LinkContestTryShowWirelessIndicator : sans réseau sans fil',
  [CH.hideWireless]: 'LinkContestTryHideWirelessIndicator : sans réseau sans fil',
  [CH.isWireless]: 'IsWirelessContest : FALSE (pas de concours sans fil)',
  [CH.withRS]: 'IsContestWithRSPlayer : FALSE (pas de joueur de Rubis / Saphir)',
  [CH.clearLink]: 'ClearLinkContestFlags : aucun drapeau de lien à effacer',
  [CH.linkPalettes]: 'LoadLinkContestPlayerPalettes : concours en réseau (phase C)',
  [CH.wirelessAdapter]: 'IsWirelessAdapterConnected : FALSE (aucun adaptateur)',
  [CH.showPainting]: 'ShowContestPainting : doublon inutilisé de la commande showcontestpainting'
}

// Variables et drapeaux de la ROM
export const VAR_CONTEST_RANK = 0x8010
export const VAR_CONTEST_CATEGORY = 0x8011
export const VAR_CONTEST_TYPE = 0x4088
export const VAR_CONTEST_HALL_STATE = 0x4086
export const PARTY_NOTHING_CHOSEN = 255
export const ENTRY_RESULT = { cant: 0, equal: 1, high: 2, egg: 3, fainted: 4 } as const
export const ARTIST_POINTS = 800 // total minimal d'un Maître pour que l'artiste peigne

// Concours en cours : le monstre inscrit, ses 3 adversaires (indices dans ContestData.opponents) et les points de la 1re manche
export interface ContestSession {
  slot: number
  category: number
  rank: number
  opponents: number[] // 3 adversaires ; le joueur est toujours le 4e (indice 3)
  round1: number[] // 4 valeurs : adversaires puis joueur
  names: { nickname: string; trainer: string; species: number; form?: number; gfx: number; shiny: boolean }[] // 4 concurrents, dans l'ordre de passage de la salle
  outcome: ContestOutcome | null
}
export const PLAYER_INDEX = CONTESTANT_COUNT - 1

// Indice du gagnant (1er au classement) ; le joueur par défaut comme le jeu
export function winnerIndex(placing: number[] | undefined): number {
  const i = (placing ?? []).findIndex((p) => p === 0)
  return i < 0 ? PLAYER_INDEX : i
}

// Rubans de concours : 5 catégories, valeur 0 (aucun) à 4 (Maître)
export const RIBBON_MAX = 4
export const emptyRibbons = (): number[] => [0, 0, 0, 0, 0]

// Éligibilité (GetContestEntryEligibility) : un ruban plus haut que le rang = déjà gagné ; égal = rang précédent gagné ; moins = pas qualifié
export function entryEligibility(ribbon: number, rank: number, egg: boolean, hp: number): number {
  if (egg) return ENTRY_RESULT.egg
  if (hp <= 0) return ENTRY_RESULT.fainted
  if (ribbon > rank) return ENTRY_RESULT.high
  if (ribbon >= rank) return ENTRY_RESULT.equal
  return ENTRY_RESULT.cant
}

// Le gagnant reçoit le ruban suivant (GiveMonContestRibbon) : renvoie les nouveaux rubans, ou null s'il n'en reçoit pas
export function withNewRibbon(ribbons: number[] | undefined, category: number, rank: number): number[] | null {
  const cur = [...(ribbons ?? emptyRibbons())]
  while (cur.length < 5) cur.push(0)
  const had = cur[category] ?? 0
  if (had > rank || had > RIBBON_MAX) return null
  cur[category] = had + 1
  return cur
}

// L'artiste peint un Maître vainqueur avec au moins 800 points (GiveMonArtistRibbon, ShouldReadyContestArtist)
export const artistReady = (o: ContestOutcome): boolean => o.place === 0 && o.rank === 3 && (o.total[o.player] ?? 0) >= ARTIST_POINTS

// Tableaux : 13 emplacements comme le jeu. 0 = peinture de l'artiste (non gardée), 1 à 8 = Hall, 9 à 13 = Musée (une par catégorie)
export const WINNER_ARTIST = 0
export const WINNER_HALL_FIRST = 1
export const HALL_WINNERS = 6 // tableaux vivants du Hall (les deux suivants ne servent pas)
export const MUSEUM_FIRST = 9
export const NUM_WINNERS = 13
export const museumSlot = (category: number): number => MUSEUM_FIRST + Math.max(0, Math.min(4, category))

// Un gagnant gardé dans la sauvegarde
export interface ContestWinnerSave {
  species: number // numéro national
  form?: number // lettre de Zarbi
  nickname: string
  trainer: string
  category: number // Hall : catégorie 0-4 ; Musée / artiste : légende = catégorie x 3 + variante (0-14)
  rank: number // 0-3, 4 = lien
  shiny: boolean
}
export const CAPTIONS_PER_CATEGORY = 3

// Garde un gagnant du Hall : tout le monde décale d'une place (le plus récent en 1re), 6 tableaux dans le Hall
export function pushHallWinner(winners: (ContestWinnerSave | null)[], w: ContestWinnerSave): (ContestWinnerSave | null)[] {
  const out = [...winners]
  while (out.length < NUM_WINNERS) out.push(null)
  for (let i = HALL_WINNERS - 1; i > 0; i--) out[i] = out[i - 1]
  out[0] = w
  return out
}

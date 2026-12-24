// Couverture des specials (fonctions du jeu appelées par les scripts), en numéros Rouge Feu (voir specialMap).
// Sert à l'hôte (GameView : « special connu » pour le garde-boucle) et aux sondes de tronçon (src/main/romEmerald.test.ts) :
// un special atteint par les scripts d'un tronçon doit être géré, sans effet voulu, ou prévu pour une étape nommée.
import { EM_DOME_CONFETTI } from './frontierDome'
import { BOX_MON_NICKNAME, MAIN_SPECIALS, ROM_SPECIALS, SHOW_STRING_VAR4 } from './daycare'
import { GAME_CLEAR_SPECIAL, STARTER_SPECIAL } from './ending'
import { IS_NATIONAL_DEX, SET_POSTGAME_FLAGS } from './kantoPostgame'
import { LEAGUE_SPECIALS } from './leagueSpecials'
import { KANTO_HOST_SPECIALS } from './kantoSpecials'
import { KANTO_FAN_SPECIALS } from './kantoFanClub'
import { BIG_GUY_OR_GIRL, FACING_DIRECTION, KANTO_PARTY_SPECIALS, NAME_RATER_CHANGED, SET_HIDDEN_ITEM_FLAG } from './kantoServices'
import { KANTO_SIZE_SPECIALS } from './kantoSize'
import { EM_SPECIAL_ONLY, specialFromEmerald } from './specialMap'
import { WALLCLOCK_EM } from './wallClock'
import { PC_OFF_SPECIALS, PC_ON_SPECIALS, PLAYER_PC_SPECIALS } from './pcAnim'
import { ROCK_SMASH_WILD, STATE_SPECIALS } from './stateSpecials'
import { SIZE_SPECIALS } from './sizeRecord'
import { EM_DRAW_ICE_CRACKS } from './iceGym'
import { CAMERA_SPECIALS, EM_RAYQUAZA_SCENE, EM_STORE_PLAYER_COORDS, EM_LEGENDARY_BATTLE, EM_CABLE_CAR, EM_RESET_HEAL_DEWFORD, EM_SET_ROUTE119_WEATHER, EM_SET_ROUTE123_WEATHER, ORB_SPECIALS, SCENE_NO_EFFECT, SHAKE_SPECIALS, TRAINER_ID_DIGIT } from './hoennScenes'
import { EM_POKENAV_START_MENU, EM_POKENAV_TUTORIAL } from './pokenav'
import { REMATCH_SPECIALS } from './emRematch'
import { DEWFORD_SPECIALS } from './dewfordTrend'
import { SB_HOST_SPECIALS, SB_NO_EFFECT } from './secretBase'
import { SB_BATTLE_SPECIALS } from './secretBaseBattle'
import { DEPT_STORE_NO_EFFECT, DEPT_STORE_SPECIALS } from './deptStore'
import { BERRY_NO_EFFECT, BERRY_SPECIALS } from './berryTree'
import { EM_NAME_RATER_SHOW, PARTY_SPECIALS } from './partySpecials'
import { EM_SAVE_GAME, TENT_SPECIALS } from './battleTent'
import { FRONTIER_NO_EFFECT, FRONTIER_SPECIALS } from './frontier'
import { HALL_SPECIALS } from './frontierHalls'
import { STEVEN_SPECIALS } from './stevenBattle'
import { HILL_SPECIALS } from './trainerHill'
import { TOWER_SPECIALS } from './trainerTower'
import { BLENDER_RECORD_SPECIALS, BLENDER_SPECIALS } from './blenderSpecials'
import { JOIN_GROUP, LEAD_GROUP, POWDER_SPECIALS, WIRELESS } from './berryPowder'
import { RELEARNER_SPECIALS } from './relearner'
import { EM_FEEDER_FRONT, EM_FEEDER_PLACE } from './safari'
import { CH, LINK_NO_EFFECT, LINK_REFUSED, SESSION_SPECIALS } from './contestHall'
import { CYCLING_SPECIALS, EM_CURRENT_MAUVILLE_MAN, EM_BARD_SONG_CHANGED, EM_PLAY_BARD_SONG, EM_PLAY_ROULETTE, EM_SLOT_MACHINE_ID, GRID_SPECIALS, OTHER_MAUVILLE_MEN } from './mauville'
import { EM_START_REGI_BATTLE, POST_LEAGUE_HOST, POST_LEAGUE_NO_EFFECT, ROAMER_API } from './postLeague'
import { LILYCOVE_SPECIALS } from './lilycove'
import { EM_GET_WEEK_COUNT, EM_POKEBLOCK_BY_NATURE, EM_UPDATE_SHOAL_TIDE } from './hoennRepaires'

import { TV_SPECIAL_IDS } from './tvShows'
import { CREATE_EVENT_MON, ISLAND_HOST_SPECIALS } from './eventIslands'
import { SEVII_FERRY_SPECIALS } from './seviiFerry'
import { DRAW_ICEFALL_CRACKS, SEVII_SIDE_SPECIALS } from './seviiSide'
import { EM_ISLAND_HOST_SPECIALS, EM_LATI_BATTLE, EM_MEW_GRASS_DONE, EM_ROOM_KEY_SPECIALS } from './emIslands'
import { AN_NO_EFFECT, AN_SPECIALS } from './frontierAnnex'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Specials d'Émeraude sans équivalent Rouge Feu traités par l'hôte (numéros Émeraude dans gSpecials, vérifiés FR/USA).
export const EM_PLAYER_BIG_GUY_GIRL = em(151) // GetPlayerBigGuyGirlString : {STR_VAR_1} = « grand garçon » / « grande fille »
export const EM_RIVAL_SON_DAUGHTER = em(152) // GetRivalSonDaughterString : {STR_VAR_1} = « fille » / « fils » (enfant du voisin)
export const EM_CHOOSE_STARTER = em(159) // ChooseStarter : sac du Prof. Seko, puis 1er combat
export const FR_OLD_MAN_TUTORIAL = 157 // StartOldManTutorialBattle (Rouge Feu) : leçon de capture à Jadielle
export const EM_WALLY_TUTORIAL = em(160) // StartWallyTutorialBattle : capture guidée de Timmy (Route 102)
export const EM_STARTER_IN_PARTY = em(304) // IsStarterInParty : le starter choisi est-il dans l'équipe ? (Centre de Clémenti)
export const EM_WALDA_NAMING = em(513) // DoWaldaNamingScreen : saisie de la phrase de Walda (Mérouville, appartement 1 2F)
export const EASY_CHAT_SCREEN = 95 // ShowEasyChatScreen : écran de mots (pas encore : abandonné par l'hôte, VAR_RESULT = 0)
export const MOVE_TUTOR = 397 // ChooseMonForMoveTutor (Émeraude 477) : donneurs de capacités, VAR_0x8005 = attaque de la table ROM
export const ENABLE_NATIONAL_DEX = 367 // EnableNational{#Dex} (Émeraude 499) : pose le drapeau « dex national »

// Textes choisis selon le sexe du joueur (table extraite de la ROM : gbaGenderStrings).
export const GENDER_STRING_SPECIALS = [EM_PLAYER_BIG_GUY_GIRL, EM_RIVAL_SON_DAUGHTER, BIG_GUY_OR_GIRL]

// Gérés par la machine à scripts elle-même (scriptVm.ts).
export const VM_SPECIALS = [CREATE_EVENT_MON, EM_LATI_BATTLE, ...EM_ROOM_KEY_SPECIALS, ...KANTO_SIZE_SPECIALS, SET_HIDDEN_ITEM_FLAG, FACING_DIRECTION, ...SIZE_SPECIALS, ...CAMERA_SPECIALS.spawn, ...CAMERA_SPECIALS.remove, EM_STORE_PLAYER_COORDS, EM_LEGENDARY_BATTLE, EM_START_REGI_BATTLE, CH.hallWarp, CH.multiplayerId, CH.rand, ...LINK_REFUSED, EM_CABLE_CAR, 287, 312, 342, GAME_CLEAR_SPECIAL, ...BLENDER_RECORD_SPECIALS, 391, 379, SHOW_STRING_VAR4, 180, ENABLE_NATIONAL_DEX, EM_WALDA_NAMING, ROCK_SMASH_WILD, ...LEAGUE_SPECIALS]

// Gérés par l'hôte (GameView.tsx) ou le processus principal.
export const HOST_SPECIALS = [
  ...MAIN_SPECIALS,
  EM_RAYQUAZA_SCENE,
  ...ROM_SPECIALS,
  ...SB_HOST_SPECIALS, // bases secrètes : entrée, base du joueur, décorations (renderer secretBaseHost, main/secretBase)
  ...SB_BATTLE_SPECIALS, // base d'un ami : propriétaire et combat (renderer secretBaseBattleHost, main/sbBattle)
  ...REMATCH_SPECIALS, // revanches des dresseurs d'Émeraude et Match Call (shared/emRematchHost, hôte du renderer)
  STARTER_SPECIAL,
  344, 345, // menus déroulants de la ROM
  158, // ChangeMonNickname
  BOX_MON_NICKNAME, // ChangeBoxMonNickname : surnom du monstre envoyé au PC
  343, // ForcePlayerOntoBike
  specialFromEmerald(WALLCLOCK_EM.start),
  specialFromEmerald(WALLCLOCK_EM.view),
  ...GENDER_STRING_SPECIALS,
  EM_CHOOSE_STARTER,
  EM_WALLY_TUTORIAL,
  FR_OLD_MAN_TUTORIAL,
  EM_STARTER_IN_PARTY,
  ...STATE_SPECIALS, // lunettes noires (Route 116), rocher du Tunnel Mérazon : exécutés dans la ROM
  EM_POKENAV_START_MENU, // tutoriel du PokéNav (Mérouville) : faux menu Start
  EM_POKENAV_TUTORIAL, // puis appel de M. Rochard
  ...PC_ON_SPECIALS, // écran du PC allumé (chambre)
  ...PC_OFF_SPECIALS,
  ...PLAYER_PC_SPECIALS, // PC du joueur : stockage d'objets
  ...DEWFORD_SPECIALS, // phrase à la mode de Myokara (processus principal, mots de la ROM)
  ...PARTY_SPECIALS, // Notateur, ruban d'effort, Fan Club de Poivressel : monstre de l'équipe (processus principal, seuils de la ROM)
  MOVE_TUTOR, // donneurs de capacités (Vantardise du Fan Club de Poivressel ; Kanto aussi)
  EM_NAME_RATER_SHOW, // Notateur : surnom changé ? (l'émission de télé viendra avec l'étape Télévision)
  ...TOWER_SPECIALS, // Tour des Dresseurs (src/main/trainerTower.ts, hôte renderer/game/towerHost.ts)
  ...HILL_SPECIALS, // Butte d'entraînement (src/main/trainerHill.ts, hôte renderer/game/hillHost.ts)
  ...STEVEN_SPECIALS, // combat multi avec Pierre (Centre spatial d'Algatia, src/main/stevenBattle.ts)
  ...FRONTIER_SPECIALS, // Tour de Combat : Points de Combat, apprenti (shared/frontier)
  ...AN_SPECIALS, // salles annexes de la Zone de Combat (renderer annexHost, main/frontierAnnex)
  ...HALL_SPECIALS, // Palais, Arène, Usine et Fosse de la Zone de Combat : CallBattle...Function (main/frontierHall, frontierPalace, frontierArena, frontierPike)
  EM_DOME_CONFETTI, // confettis du Dôme de Combat (renderer DomeConfetti)
  ...TENT_SPECIALS, // Tente de combat de Poivressel (sous-fonctions : TENT_SUBFUNCS, le reste pour la Zone de Combat)
  EM_SAVE_GAME, // SaveGame : sauvegarde à l'endroit du joueur, VAR_RESULT = 1
  ...CYCLING_SPECIALS, // vélos Course / Cross (Rydel), défi et record de la Piste Cyclable (textes et note de la ROM)
  ...GRID_SPECIALS, // portes de l'arène de Clémenti (EM148/149) aussi ; barrières électriques de l'arène de Voltère : fonctions de la ROM sur la grille de la carte
  EM_SLOT_MACHINE_ID, // GetSlotMachineId : chance de la machine (tables de la ROM + tendance de Myokara)
  EM_PLAY_ROULETTE, // PlayRoulette : écran de la roulette (règles, images et textes de la ROM ; jetons du joueur)
  ...POWDER_SPECIALS, // Poudre Baies et Croque-Baies (renderer berryPowderHost)
  WIRELESS,
  LEAD_GROUP,
  JOIN_GROUP,
  ...BLENDER_SPECIALS, // mixeur à baies du hall des concours : case libre du Coffret, écran du mixeur (renderer BlenderScreen, main/blenderIpc)
  EM_CURRENT_MAUVILLE_MAN, // vieil homme du Centre de Lavandia : toujours le barde (pas d'échange de sauvegardes)
  EM_UPDATE_SHOAL_TIDE, // marée de la Grotte Tréfonds (renderer GameView)
  EM_GET_WEEK_COUNT, // semaines (main/hoennSpecials)
  EM_POKEBLOCK_BY_NATURE, // saveur aimée du 1er monstre (main/hoennSpecials)
  ...ORB_SPECIALS, // lueur de l'orbe (EM284/285 : Repaire Magma, Caverne Fondmer)
  ...SHAKE_SPECIALS, // secousse de l'écran (ShakeCamera, tremblement de la Tour Mirage)
  ...RELEARNER_SPECIALS, // maître des attaques d'Autéquia (et de Rouge Feu) : choix du monstre, attaque, oubli (main/moveRelearner)
  EM_DRAW_ICE_CRACKS, // glace fendue de l'arène d'Atalanopolis (renderer GameView, shared/iceGym)
  EM_SET_ROUTE119_WEATHER, // cycle météo de la Route 119 (renderer weatherFx)
  EM_SET_ROUTE123_WEATHER, // et de la Route 123
  ...DEPT_STORE_SPECIALS, // ascenseur du grand magasin de Nénucrique : étage actuel, curseur, secousse (shared/deptStore)
  TRAINER_ID_DIGIT, // dernier chiffre du numéro de dresseur (main/hoennSpecials)
  EM_RESET_HEAL_DEWFORD, // lieu de soin de Myokara -> Clémenti (main/hoennSpecials)
  EM_FEEDER_FRONT, // mangeoires à blocs du Parc Safari de Hoenn (renderer safariHost, main/safari)
  EM_FEEDER_PLACE,
  ...BERRY_SPECIALS, // arbres à baies : état en temps réel dans la sauvegarde (main/berries, shared/berryTree)
  EM_BARD_SONG_CHANGED, // chanson du barde jamais changée (pas d'écran de mots : EASY_CHAT)
  ...SESSION_SPECIALS, // concours : inscription, adversaires, résultats, rubans, tableaux du musée (main/contestSpecials, shared/contestHall)
  ...LILYCOVE_SPECIALS, // Nénucrique : loterie, Fan Club, dames du Centre (renderer lilycoveHost, shared/lilycove, main/lilycoveSpecials)
  ...POST_LEAGUE_HOST, // Régis (énigmes, secousses, équipe), errant, dex de Hoenn, météo anormale, menu du ferry (renderer postLeagueHost, main/postLeague)
  ...Object.values(ROAMER_API),
  ...KANTO_PARTY_SPECIALS, // Rouge Feu : équipe et dex (main/kantoParty)
  NAME_RATER_CHANGED, // Noteur de surnoms : surnom changé ?
  EASY_CHAT_SCREEN, ...TV_SPECIAL_IDS, // mots choisis, télé, reporters, chanson du barde (renderer tvHost)
  ...KANTO_FAN_SPECIALS, // Rouge Feu : Fan Club des dresseurs de Safrania (shared/kantoFanClub)
  ...KANTO_HOST_SPECIALS, // Rouge Feu : Îles Écume, téléporteur de Léo, lumières de la Ligue, diplôme (renderer kantoHost)
  ...SEVII_SIDE_SPECIALS, // Sevii : Cap Falaise, Résidence Superbe, poupées d'Olga (renderer seviiHost, main/seviiSide)
  DRAW_ICEFALL_CRACKS, // Grotte de Glace (renderer GameView, shared/iceGym)
  ...SEVII_FERRY_SPECIALS, // bateau des Îles Sevii (renderer seviiHost, main/gbaSevii)
  ...ISLAND_HOST_SPECIALS, // Île Aurore et Roc Nombril (renderer seviiHost, shared/eventIslands)
  ...EM_ISLAND_HOST_SPECIALS, // Émeraude : roche de Deoxys, Mew, ailes de Ho-Oh (renderer seviiHost, shared/emIslands)
  IS_NATIONAL_DEX, // Rouge Feu : dex national reçu ? (VM)
  CH.showPic, CH.hidePic // image du monstre qui entre en salle (renderer contestHost)
]

// Sans effet voulu chez nous (le special renvoie 0 et le script continue comme dans le jeu).
export const NO_EFFECT: Record<number, string> = {
  ...FRONTIER_NO_EFFECT, // Zone de Combat : fenêtres, réseau, reporter (shared/frontier)
  ...AN_NO_EFFECT, // salles annexes de la Zone (shared/frontierAnnex)
  ...Object.fromEntries(SB_NO_EFFECT.map((n) => [n, 'bases secrètes : registre, drapeaux de combat, compteurs de télé (pas chez nous)'])),
  ...LINK_NO_EFFECT, // concours : réseau, debug et code mort (shared/contestHall)
  ...SCENE_NO_EFFECT, // effets visuels de la Tour Mirage
  ...DEPT_STORE_NO_EFFECT, // cadre de l'ascenseur du grand magasin
  ...Object.fromEntries(BERRY_NO_EFFECT.map((n) => [n, 'baies : animation de l arrosoir, compteurs de la télé (sans effet ici)'])),
  [SET_POSTGAME_FLAGS]: 'SetPostgameFlags : options de liaison entre cartouches et point de reprise après la Ligue (rien chez nous)',
  385: 'SetUnlocked{#Dex}Flags : options du {#Dex} débloquées, le nôtre les a toujours',
  421: 'DoCredits : script du Plateau Indigo jamais déclenché chez nous, le générique est déjà joué par 272',
  359: 'UpdateTrainerCardPhotoIcons : icônes de la photo du Corner ; notre carte Dresseur est refaite, pas de photo',
  434: 'BrailleCursorToggle : le curseur sous le braille n\'est pas dessiné',
  360: 'StickerManGetBragFlags : autocollants de la carte Dresseur, absents de la nôtre (0 = rien à montrer)',
  361: 'SetUsedPkmnCenterQuestLogEvent : journal de quête, pas repris',
  196: 'ShowBattleRecords : la sauvegarde ne garde pas de records de combat entre joueurs (ceux de la Tour des Dresseurs : towerHost)',
  [EM_MEW_GRASS_DONE]: 'DestroyMewEmergingGrassSprite : la touffe qui s\'agite n\'est pas dessinée',
  357: 'ShouldShowBoxWasFullMessage : 0 = pas de message « boîte pleine »',
  [em(65)]: 'TurnOffTVScreen : écran de télé (décor seul)',
  [em(502)]: 'TurnOnTVScreen : écran de télé (décor seul)',
  142: 'DrawWholeMapView : redessine la carte, la nôtre l\'est toujours',
  308: 'IsPokerusInParty : pas de Pokérus chez nous (0)',
  430: 'IsBadEggInParty : pas d\'oeuf raté (0)',
  339: 'DoesPartyHaveEnigmaBerry : pas de Baie Enigma (0)',
  384: 'ValidateSavedWonderCard : pas de Cadeau Mystère (0)',
  [em(504)]: 'ShouldDistributeEonTicket : pas de distribution du Passe Éon (0)',
  [em(515)]: 'PlayerNotAtTrainerHillEntrance : infirmière gérée par l\'hôte, 0 = soin normal',
  [em(519)]: 'PlayerFaceTrainerAfterBattle : le joueur fait déjà face au dresseur qui l\'a repéré (MapScene)',
  39: 'SavePlayerParty : notre équipe n\'est jamais remplacée (combat de Timmy, monstres loués de la Tente : équipes à part)',
  40: 'LoadPlayerParty : rien à remettre, l\'équipe n\'a pas bougé',
  [em(303)]: 'LoadWallyZigzagoon : le monstre de Timmy est créé par le combat guidé lui-même (gbaWallyBattle)',
  50: 'IsEnigmaBerryValid : pas de Baie Enigma (0)',
  [em(198)]: 'CheckDaycareMonReceivedMail : pas de courrier tenu par les monstres de la Pension (0, pas de message « amical avec les dresseurs »)',
  [em(408)]: 'ShouldTryGetTrainerScript : 0 = jamais deux dresseurs en vue a la fois (arene de Vermilava), gotobeatenscript jamais atteint',
  ...Object.fromEntries(POST_LEAGUE_NO_EFFECT.map((n) => [n, 'GetLilycoveSSTidalSelection : le menu a déjà rangé le choix dans VAR_RESULT'])),
  [em(512)]: 'TryBufferWaldaPhrase : 0 = Walda n\'a pas encore de phrase (saisie : EM513)',
  [em(514)]: 'TryGetWallpaperWithWaldaPhrase : jamais atteint, la saisie de EM513 est toujours abandonnée'
}

const CABLE_CLUB = 'Club Câble du Centre 2F (étape 4, échange et combat entre joueurs)'
const BERRIES = 'arbres à baies (étape Baies)'
const MAUVILLE_MAN = 'vieil homme du Centre de Lavandia (étape Télévision : barde chanté, autres personnages reçus par échange de sauvegardes)'
const BLENDER = 'mixeur en réseau : se joue par les mixeurs du hall, choix « Avec mes amis » (shared/coop/blendNet)'

// Pas encore gérés : l'étape qui s'en charge (la sonde les liste, le test ne casse pas).
export const LATER: Record<number, string> = {
  ...Object.fromEntries([285, 322, em(238)].map((n) => [n, 'e-Carte : lecteur de la maison Mystère (Pacifiville), plus tard'])),
  ...Object.fromEntries([402, 398, 438, 405, 422].map((n) => [n, 'Coin jeux d\'Algatia (Corner de jeu 1F) : mini-jeux en réseau, plus tard'])),
  ...Object.fromEntries(OTHER_MAUVILLE_MEN.filter((n) => !TV_SPECIAL_IDS.includes(n)).map((n) => [n, `${MAUVILLE_MAN} ; jamais atteint, EM100 rend le barde`])),
  ...Object.fromEntries([1, 2, 28, 29, 30, 31, 61, 386, 295, 296, 331, 365, 387, 435, em(31), em(34), em(473)].map((n) => [n, CABLE_CLUB])),
  ...Object.fromEntries([37, 38, 39].map((n) => [em(n), BLENDER])),
  ...Object.fromEntries([94].map((n) => [n, BERRIES]))
}

export function hostKnows(id: number): boolean {
  return HOST_SPECIALS.includes(id)
}

// 'ok' géré, 'none' sans effet voulu, 'later' prévu, 'missing' oublié.
export function coverageOf(id: number): 'ok' | 'none' | 'later' | 'missing' {
  if (HOST_SPECIALS.includes(id) || VM_SPECIALS.includes(id)) return 'ok'
  if (id in NO_EFFECT) return 'none'
  if (id in LATER) return 'later'
  return 'missing'
}

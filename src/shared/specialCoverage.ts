// Couverture des specials (fonctions du jeu appelées par les scripts), en numéros Rouge Feu (voir specialMap).
// Sert à l'hôte (GameView : « special connu » pour le garde-boucle) et aux sondes de tronçon (src/main/romEmerald.test.ts) :
// un special atteint par les scripts d'un tronçon doit être géré, sans effet voulu, ou prévu pour une étape nommée.
import { BOX_MON_NICKNAME, MAIN_SPECIALS, ROM_SPECIALS, SHOW_STRING_VAR4 } from './daycare'
import { GAME_CLEAR_SPECIAL, STARTER_SPECIAL } from './ending'
import { EM_SPECIAL_ONLY, specialFromEmerald } from './specialMap'
import { WALLCLOCK_EM } from './wallClock'
import { PC_OFF_SPECIALS, PC_ON_SPECIALS, PLAYER_PC_SPECIALS } from './pcAnim'
import { ROCK_SMASH_WILD, STATE_SPECIALS } from './stateSpecials'
import { EM_ABNORMAL_WEATHER, EM_CABLE_CAR, EM_RESET_HEAL_DEWFORD, EM_SET_ROUTE119_WEATHER, EM_SET_ROUTE123_WEATHER, SCENE_NO_EFFECT, SHAKE_SPECIALS, TRAINER_ID_DIGIT } from './hoennScenes'
import { EM_POKENAV_START_MENU, EM_POKENAV_TUTORIAL } from './pokenav'
import { DEWFORD_SPECIALS } from './dewfordTrend'
import { DEPT_STORE_NO_EFFECT, DEPT_STORE_SPECIALS } from './deptStore'
import { BERRY_NO_EFFECT, BERRY_SPECIALS } from './berryTree'
import { EM_NAME_RATER_SHOW, PARTY_SPECIALS } from './partySpecials'
import { EM_SAVE_GAME, TENT_SPECIALS } from './battleTent'
import { BLENDER_SPECIALS } from './blenderSpecials'
import { RELEARNER_SPECIALS } from './relearner'
import { EM_FEEDER_FRONT, EM_FEEDER_PLACE } from './safari'
import { CYCLING_SPECIALS, EM_CURRENT_MAUVILLE_MAN, EM_BARD_SONG_CHANGED, EM_PLAY_BARD_SONG, EM_PLAY_ROULETTE, EM_SLOT_MACHINE_ID, GRID_SPECIALS, OTHER_MAUVILLE_MEN } from './mauville'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Specials d'Émeraude sans équivalent Rouge Feu traités par l'hôte (numéros Émeraude dans gSpecials, vérifiés FR/USA).
export const EM_PLAYER_BIG_GUY_GIRL = em(151) // GetPlayerBigGuyGirlString : {STR_VAR_1} = « grand garçon » / « grande fille »
export const EM_RIVAL_SON_DAUGHTER = em(152) // GetRivalSonDaughterString : {STR_VAR_1} = « fille » / « fils » (enfant du voisin)
export const EM_CHOOSE_STARTER = em(159) // ChooseStarter : sac du Prof. Seko, puis 1er combat
export const EM_WALLY_TUTORIAL = em(160) // StartWallyTutorialBattle : capture guidée de Timmy (Route 102)
export const EM_STARTER_IN_PARTY = em(304) // IsStarterInParty : le starter choisi est-il dans l'équipe ? (Centre de Clémenti)
export const EM_WALDA_NAMING = em(513) // DoWaldaNamingScreen : saisie de la phrase de Walda (Mérouville, appartement 1 2F)
export const EASY_CHAT_SCREEN = 95 // ShowEasyChatScreen : écran de mots (pas encore : abandonné par l'hôte, VAR_RESULT = 0)
export const MOVE_TUTOR = 397 // ChooseMonForMoveTutor (Émeraude 477) : donneurs de capacités, VAR_0x8005 = attaque de la table ROM
export const ENABLE_NATIONAL_DEX = 367 // EnableNational{#Dex} (Émeraude 499) : pose le drapeau « dex national »

// Textes choisis selon le sexe du joueur (table extraite de la ROM : gbaGenderStrings).
export const GENDER_STRING_SPECIALS = [EM_PLAYER_BIG_GUY_GIRL, EM_RIVAL_SON_DAUGHTER]

// Gérés par la machine à scripts elle-même (scriptVm.ts).
export const VM_SPECIALS = [EM_CABLE_CAR, 287, 312, 342, GAME_CLEAR_SPECIAL, 391, 379, SHOW_STRING_VAR4, 180, ENABLE_NATIONAL_DEX, EM_WALDA_NAMING, ROCK_SMASH_WILD]

// Gérés par l'hôte (GameView.tsx) ou le processus principal.
export const HOST_SPECIALS = [
  ...MAIN_SPECIALS,
  ...ROM_SPECIALS,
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
  ...TENT_SPECIALS, // Tente de combat de Poivressel (sous-fonctions : TENT_SUBFUNCS, le reste pour la Zone de Combat)
  EM_SAVE_GAME, // SaveGame : sauvegarde à l'endroit du joueur, VAR_RESULT = 1
  ...CYCLING_SPECIALS, // vélos Course / Cross (Rydel), défi et record de la Piste Cyclable (textes et note de la ROM)
  ...GRID_SPECIALS, // portes de l'arène de Clémenti (EM148/149) aussi ; barrières électriques de l'arène de Voltère : fonctions de la ROM sur la grille de la carte
  EM_SLOT_MACHINE_ID, // GetSlotMachineId : chance de la machine (tables de la ROM + tendance de Myokara)
  EM_PLAY_ROULETTE, // PlayRoulette : écran de la roulette (règles, images et textes de la ROM ; jetons du joueur)
  ...BLENDER_SPECIALS, // mixeur à baies du hall des concours : case libre du Coffret, écran du mixeur (renderer BlenderScreen, main/blenderIpc)
  EM_CURRENT_MAUVILLE_MAN, // vieil homme du Centre de Lavandia : toujours le barde (pas d'échange de sauvegardes)
  ...SHAKE_SPECIALS, // secousse de l'écran (ShakeCamera, tremblement de la Tour Mirage)
  ...RELEARNER_SPECIALS, // maître des attaques d'Autéquia (et de Rouge Feu) : choix du monstre, attaque, oubli (main/moveRelearner)
  EM_SET_ROUTE119_WEATHER, // cycle météo de la Route 119 (renderer weatherFx)
  EM_SET_ROUTE123_WEATHER, // et de la Route 123
  ...DEPT_STORE_SPECIALS, // ascenseur du grand magasin de Nénucrique : étage actuel, curseur, secousse (shared/deptStore)
  TRAINER_ID_DIGIT, // dernier chiffre du numéro de dresseur (main/hoennSpecials)
  EM_RESET_HEAL_DEWFORD, // lieu de soin de Myokara -> Clémenti (main/hoennSpecials)
  EM_FEEDER_FRONT, // mangeoires à blocs du Parc Safari de Hoenn (renderer safariHost, main/safari)
  EM_FEEDER_PLACE,
  ...BERRY_SPECIALS, // arbres à baies : état en temps réel dans la sauvegarde (main/berries, shared/berryTree)
  EM_BARD_SONG_CHANGED // chanson du barde jamais changée (pas d'écran de mots : EASY_CHAT)
]

// Sans effet voulu chez nous (le special renvoie 0 et le script continue comme dans le jeu).
export const NO_EFFECT: Record<number, string> = {
  ...SCENE_NO_EFFECT, // effets visuels de la Tour Mirage
  ...DEPT_STORE_NO_EFFECT, // cadre de l'ascenseur du grand magasin
  ...Object.fromEntries(BERRY_NO_EFFECT.map((n) => [n, 'baies : animation de l arrosoir, compteurs de la télé (sans effet ici)'])),
  [em(240)]: 'CallBattleArenaFunction : série de victoires de l\'Arène, bloc de la Tente d\'Autéquia jamais atteint (code mort du jeu)',
  385: 'SetUnlocked{#Dex}Flags : options du {#Dex} débloquées, le nôtre les a toujours',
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
  [em(512)]: 'TryBufferWaldaPhrase : 0 = Walda n\'a pas encore de phrase (saisie : EM513)',
  [em(514)]: 'TryGetWallpaperWithWaldaPhrase : jamais atteint, la saisie de EM513 est toujours abandonnée'
}

const CABLE_CLUB = 'Club Câble du Centre 2F (étape 4, échange et combat entre joueurs)'
const BERRIES = 'arbres à baies (étape Baies)'
const POKENAV = 'Match Call / revanches (étape PokéNav)'
const TV = 'émissions et interviews de télé (étape Télévision)'
const BERRY_POWDER = 'poudre de baies du Croque-Baies (étape Baies : sans poudre, le vendeur du marché de Poivressel explique seulement)'
const EASY_CHAT = 'mots choisis (profil, interviews, Walda : étape Easy Chat)'
const MAUVILLE_MAN = 'vieil homme du Centre de Lavandia (étape Télévision : barde chanté, autres personnages reçus par échange de sauvegardes)'
const LILYCOVE_FAN_CLUB = 'Fan Club des dresseurs de Nénucrique (étape B7a-2 : fans du joueur, état gardé dans la sauvegarde ; émissions : ' + TV + ')'
const LILYCOVE_LOTTERY = 'Loterie du grand magasin de Nénucrique (étape B7a-2 : numéro du jour, numéros de dresseur des monstres, lots de la ROM)'
const LILYCOVE_LADIES = 'dames de Nénucrique (étape B7a-2 : Dame aux services, Dame au quiz ; mots choisis ' + EASY_CHAT + ')'
const CONTESTS = 'concours (étape B7d : Hall de Nénucrique)'
const BLENDER = 'mixeur de baies en réseau (phase C : plusieurs joueurs) / records de vitesse du hall (étape B7c-3)'
const MUSEUM = 'musée d\'art de Nénucrique : tableaux des concours (étape B7e)'
const GABBY_TY = `reporters de télé de la Route 111 (Gabby et Ty) : ${TV} ; 0 = 1re apparition, combat double joué, interview abandonnée (95)`

// Pas encore gérés : l'étape qui s'en charge (la sonde les liste, le test ne casse pas).
export const LATER: Record<number, string> = {
  297: 'InitRoamer : Latios/Latias errant, après la Ligue (B10)',
  [em(337)]: 'HasAllHoennMons : dex national après la Ligue (B10)',
  [em(243)]: 'CallBattlePyramidFunction : Zone de Combat (B10)',
  [em(70)]: `InterviewBefore : ${TV} ; 0 = pas encore interviewé, puis l'écran de mots est abandonné (95)`,
  [em(71)]: `InterviewAfter : ${TV}`,
  ...Object.fromEntries([412, 413, 416, 418, em(465), em(466)].map((n) => [n, BERRY_POWDER])),
  [em(18)]: 'InitSecretBaseDecorationSprites : poupées de la chambre (bases secrètes, B4)',
  57: `ShouldTryRematchBattle : ${POKENAV}`,
  [em(489)]: `SetMatchCallRegisteredFlag : ${POKENAV}`,
  [em(497)]: `IsTrainerRegistered : ${POKENAV}`,
  58: `IsTrainerReadyForRematch : ${POKENAV}`,
  ...Object.fromEntries(EM_ABNORMAL_WEATHER.map((n) => [n, 'météo anormale (Institut météo, seulement après la Ligue : Kyogre / Groudon, Grotte Terra / Marine, B10)'])),
  [EASY_CHAT_SCREEN]: `ShowEasyChatScreen : ${EASY_CHAT}`,
  [em(99)]: `ShowEasyChatProfile : ${EASY_CHAT}`,
  [EM_PLAY_BARD_SONG]: `PlayBardSong : ${MAUVILLE_MAN} ; l'hôte rend la main tout de suite`,
  ...Object.fromEntries(OTHER_MAUVILLE_MEN.map((n) => [n, `${MAUVILLE_MAN} ; jamais atteint, EM100 rend le barde`])),
  ...Object.fromEntries([1, 2, 28, 29, 30, 31, 61, 386, 295, 296, 331, 362, 363, 364, 365, 387, 411, 435, em(31), em(34), em(473)].map((n) => [n, CABLE_CLUB])),
  ...Object.fromEntries([175, 176, 177, 180, 181, 182].map((n) => [em(n), GABBY_TY])),
  ...Object.fromEntries([166, 167, 168, 170, 346, 347, 349].map((n) => [em(n), LILYCOVE_FAN_CLUB])),
  ...Object.fromEntries([260, 261, 339, 220, 221, 345].map((n) => [em(n), LILYCOVE_LOTTERY])),
  ...Object.fromEntries([364, ...Array.from({ length: 41 }, (_, i) => 365 + i)].map((n) => [em(n), LILYCOVE_LADIES])),
  ...Object.fromEntries([73, 80, 83, 86, 87, 89, 93, 94, 302, 443, 444, 445, 95].map((n) => [em(n), CONTESTS])),
  ...Object.fromEntries([37, 38, 39, 262, 524].map((n) => [em(n), BLENDER])),
  ...Object.fromEntries([138, 140].map((n) => [em(n), MUSEUM])),
  [em(267)]: 'Special_ShowDiploma : diplôme du motel de Nénucrique (étape B7a-2, après la collection complète)',
  ...Object.fromEntries([500, 501].map((n) => [em(n), 'ferry de Nénucrique : étape B10 (îles lointaines, hors histoire)'])),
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

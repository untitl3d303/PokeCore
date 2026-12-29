import type { BattleRules } from './battleRules'
import type { MegaState } from './mega'
import { emptyPc, type PcData } from './pcStorage'
import type { Feeder, Pokeblock } from './safariEm'
import type { DaycareData } from './daycare'
import { emptyScriptState, type ScriptState } from './scriptVm'
import { START_MONEY } from './shop'
import type { GameMode, TrustCard } from './trust'
import type { RandomOptions } from './randomizer/options'
import type { NuzlockeRules, NuzlockeState } from './nuzlocke'
import type { ShinyHuntSave } from './shinyHunt'
import type { SoulLinkSave } from './soulLink'
import type { Region } from './game'

export type StatId = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe'
export type Stats = Record<StatId, number>

export const STAT_IDS: StatId[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

export interface StoredMon {
  uid: string
  species: string
  nickname?: string
  level: number
  exp: number
  nature: string
  ability: string
  ivs: Stats
  evs: Stats
  moves: string[]
  shiny: boolean
  letter?: number // Zarbi : 0 à 27 (A..Z, « ! », « ? ») ; absente = déduite de l'uid (shared/unown)
  gender: 'M' | 'F' | 'N'
  ball: string
  originGame: string
  originTrainer: string
  caughtAt: number
  heldItem?: string
  currentHp: number
  status?: string // brn, par, slp, frz, psn ou tox
  pp?: number[] // PP restants de chaque attaque (même ordre que moves)
  ppUps?: number[] // nombre de PP Plus (0 à 3) de chaque attaque
  tmMoves?: string[] // attaques déjà apprises par CT/CS : réapprenables gratuitement depuis l'équipe
  friendship?: number // bonheur (0 à 255, 70 au départ) : évolutions Pichu, Golbat, Eevee...
  evoBlock?: number // niveau auquel le joueur a refusé l'évolution (B) : plus proposée tant qu'il ne monte pas
  illegit?: boolean // créé ou modifié par le menu dev : distingué dans le PC du lanceur
  trust?: TrustCard // fiche d'identité et journal de vie (préparation du PvP en ligne)
  egg?: number // oeuf : cycles de 256 pas avant éclosion (absent = monstre normal)
  metLocation?: string // nom de la zone où il a été rencontré (capture sauvage)
  dead?: true // mort (Mode K.O. / Nuzlocke) : reste au PC (cimetière), jamais retirable
  hmOnly?: true // capturé grâce à l'exception CS du Nuzlocke : ne combat jamais
  linkZone?: string // Soul Link : zone de la 1re rencontre, lie ce monstre aux captures des autres joueurs dans la même zone
  ribbons?: string[] // rubans reçus hors concours ('effort' : Poivressel ; 'artist' : peintre de Nénucrique)
  contestRibbons?: number[] // rubans de concours par catégorie (sang-froid, beauté, grâce, intelligence, robustesse) : 0 aucun, 1 à 4 = Normal, Super, Hyper, Maître
  tradedIn?: true // reçu par échange : ne compte pas pour le dex Shiny (sauf évolution par échange)
  metLevel?: number // Unys : niveau à la rencontre
  shinyOdds?: number // Shiny : taux réel de son tirage (1 sur N) ; absent = Shiny d'avant le step 501
  candyMode?: true // né ou monté dans une partie en mode Super Bonbon : pas légitime en Arène
  sinnohRibbons?: number[] // rubans de concours de Sinnoh (même forme que contestRibbons, comptés à part)
  cond?: Partial<import('./pokeblock').Conditions> // conditions de concours (sang-froid, beauté, grâce, intelligence, robustesse, lustre) données par les blocs ; absent = 0
}

export interface UnysBoat {
  rooms: { model: number; kind: number; trainer: number; values: [number, number]; done: boolean }[] // sorte : 0 Dresseur, 1 passager, 2 couple
  sides: number[] // Dresseurs par bord puis par couleur de porte
  clock: number // images écoulées
  stopped: boolean
}

export interface SaveData {
  money: number // PROVISOIRE : 3000 au départ
  unysTraded?: Record<number, { species: string; level: number; ability: string; nature: string; gender: 'M' | 'F' | 'N'; nickname?: string }> // Unys : monstres donnés aux habitants
  unysSteps?: { count: number; on: boolean } // Unys : podomètre d'un habitant
  unysGymTeams?: Record<number, number[]> // Unys : espèces qui ont gagné chaque Badge
  unysBoat?: UnysBoat // Unys : croisière en cours
  unysHollows?: import('./unysRunHollow').UnysHollows // Unys : Trouées Cachées
  unysFused?: StoredMon // Unys : dragon fusionné avec Kyurem (Pointeaux ADN)
  contestWinners?: (import('./contestHall').ContestWinnerSave | null)[] // gagnants des concours (13 places, voir contestHall) : tableaux du Hall et du Musée de Nénucrique
  berryPowder?: number // Poudre Baies (Pot Poudre), 0 à 99999
  berryCrushRecords?: number[] // meilleures vitesses du Croque-Baies (2, 3, 4, 5 joueurs), en 256es d'appuis par seconde
  blenderRecords?: number[] // records de vitesse du mixeur à baies (2, 3, 4 joueurs), en centièmes de tour par minute
  coins?: number // jetons de la salle de jeux (Boîte Jetons), 9999 au plus (50 000 sur DS) ; absent = 0
  quickItem?: string // objet assigné au bouton rapide (clé du sac)
  flute?: 'black' | 'white' // Flûte Noire (moins de rencontres) ou Blanche (plus) jouée
  repelSteps?: number // pas restants de l'effet Repousse
  vsSeekerSteps?: number // Cherche VS : pas faits avec l'objet dans le Sac (100 = batterie pleine)
  watchFrom?: number // montre de Sinnoh : total des pas quand le podomètre est parti de zéro
  watchPrefs?: import('./sinnohWatchAppState').WatchPrefs // montre de Sinnoh : couleur, jours cochés, dessin
  watchMarks?: { x: number; y: number }[] // montre de Sinnoh : places des 6 repères de la carte
  watchHistory?: { uid: string; dex: number; at: number; letter?: number }[] // montre de Sinnoh : dernières créatures obtenues, gardées même relâchées
  repelItem?: string // dernier Repousse utilisé (clé du sac) : proposé de nouveau à la fin de l'effet
  repelMax?: number // pas du dernier Repousse utilisé (compteur affiché)
  hotbar?: (string | null)[] // 10 raccourcis d'objets (touches 1 à 0), clés du sac
  safari?: { balls: number; steps: number; feeders?: Feeder[]; from?: SaveLocation } // Hoenn : feeders = mangeoires posées ; au Parc Safari : Safari Balls et pas restants (absent = pas au Parc)
  johtoBug?: import('./johtoBug').JohtoBugSave // Johto : concours d'insectes (équipe confiée)
  parkWaiting?: StoredMon[] // Parc de l'Amitié : passées d'une autre partie, pas encore rangées au PC
  parkFrom?: Record<string, string> // Parc de l'Amitié : partie d'origine de chacune
  park?: import('./sinnohPark').ParkShow // Parc de l'Amitié : épreuve en cours ou finie
  johtoSafari?: import('./johtoSafari').JohtoSafariSave // Johto : Parc Safari (zones posées, Balls, prises)
  johtoAthlon?: import('./johtoAthlon').AthlonSave // Johto : Pokéathlon (points, relevés, prix du jour)
  johtoJuice?: import('./johtoJuice').JuiceSave // Johto : Shaker, jus prêt et bonus bus
  seals?: import('./sinnohSeals').SealSave // Sinnoh et Johto : sceaux, capsules et leurs porteurs
  pokeblocks?: Pokeblock[] // blocs du Coffret (Hoenn ; remplis par le mixeur et les concours, B7)
  respawn?: number // lieu de soin (setrespawn) : 1 = Bourg Palette
  sinnohRespawn?: SaveLocation // Sinnoh : case devant le dernier Centre qui a soigné
  sinnohUnder?: import('./sinnohUnder').UnderSave // Platine : Souterrain (retour, bonjours, compteur de Spiritomb)
  version: 1
  region?: Region // région jouée (absent = Kanto, anciennes sauvegardes)
  gameMode?: GameMode // mode de jeu de la partie (absent = Classique)
  tainted?: boolean // une triche a touché la partie : plus aucun monstre certifiable
  trainerName: string
  shinyOdds: number
  random?: RandomOptions // Random choisi à la création (figé à la fin du discours du Prof.)
  battleRules?: BattleRules // règles de combat de la partie ; absent = comme le jeu
  mega?: boolean // Méga-Évolutions allumées ; absent = éteintes (parties d'avant)
  megaGifts?: MegaState // bracelet et gemmes reçus des champions
  lockedRules?: { permadeath: boolean; koMode?: boolean; nuzlocke: NuzlockeRules | null } // koMode = case « Mode K.O. » : morts perdus à jamais, équipe morte = fin de la run // Mode K.O. + Nuzlocke figés au début de la partie
  nuzlocke?: NuzlockeState // suivi du Nuzlocke (zones, doublons, secondes chances...)
  soulLink?: SoulLinkSave // Soul Link : mes captures liées + celles des autres joueurs (soulLink.ts)
  shinyHunt?: ShinyHuntSave // dex Shiny (pour toujours), dernières captures Shiny, chaîne de captures
  party: StoredMon[]
  pc: PcData // stockage PC : 14 boîtes de 30 places
  story: ScriptState // drapeaux et variables de l'histoire
  newGameInit?: boolean // le script de nouvelle partie de la ROM (PNJ cachés au départ) a été appliqué
  clockStart?: string // horloge murale réglée (Émeraude) : date locale AAAA-MM-JJ, début du temps du jeu (src/shared/gameClock.ts)
  items: Record<string, number> // sac : identifiant Showdown -> quantité
  lastToPc?: string // uid du dernier monstre envoyé au PC (équipe pleine)
  pcItems?: Record<string, number> // PC du joueur (objets rangés) ; absent = objets de départ de la ROM pas encore posés
  dex: { seen: number[]; caught: number[]; unownSeen?: number; unown?: number[] } // numéros du dex ; unownSeen : première lettre de Zarbi vue ; unown : lettres vues à Johto
  visited?: string[] // cartes de l'extérieur déjà visitées ("groupe-carte"), destinations du Vol
  visitedZones?: number[] // zones déjà visitées (villes, routes, grottes ; coop/seenZones) : on ne rejoint un ami que là
  location?: SaveLocation // où le joueur se trouvait à la dernière sauvegarde manuelle
  savedAt?: string // date de la dernière sauvegarde manuelle (ISO)
  playSeconds?: number // temps de jeu cumulé (secondes), mis à jour à chaque sauvegarde
  steps?: number // nombre de pas faits sur la carte (carte Dresseur)
  dsCounts?: { hof?: number; hatched?: number; planted?: number; ground?: number } // Platine : comptes demandés par la villa
  wildBattles?: number // combats contre un monstre sauvage, Safari compris (carte Dresseur, step 568)
  wildKos?: number // monstres sauvages mis K.O. (pas les captures ; carte Dresseur, step 568)
  intro?: { gender: 0 | 1; rivalName: string; pronoun?: import('./pronoun').Pronoun } // présent = le discours d'ouverture du Prof. a été fait
  roamer?: import('./postLeague').RoamerState // Latios / Latias errant (Émeraude, après la Ligue)
  honey?: import('./honey').HoneyState // Sinnoh : arbres à Miel enduits
  sinnohRoam?: import('./sinnohRoam').SinnohRoam // créatures errantes de Sinnoh
  johtoRoam?: import('./johtoRoam').JohtoRoam // HeartGold : créatures errantes
  sinnohBerries?: import('./sinnohBerries').SinnohBerrySave // Platine : plants de baies
  sinnohPoffins?: import('./sinnohPoffin').Poffin[] // Platine : Boîte à Poffins
  sinnohFashion?: import('./sinnohFashion').FashionSave // Platine : accessoires et fonds de la Boîte Mode
  dsPhotos?: import('./dsPhoto').DsPhotoSave // Platine et HeartGold : portrait accroché et album
  sinnohSeabreak?: true // stèle de la route 224 gravée : chemin du Paradis Fleuri ouvert
  sinnohEventGifts?: true // objets d'évènement reçus après la Ligue (Sinnoh)
  sinnohJournal?: import('./sinnohJournal').JournalPage[] // Platine : pages du Journal, la plus récente d'abord
  sinnohToughWords?: number[] // Platine : mots à la mode appris chez le spécialiste de Frimapic
  trainerId?: number // numéro de dresseur (0-65535), tiré à la 1re lecture par un special de Hoenn (baie de la Route 120)
  sbFought?: { day: number; keys: string[] } // bases d'amis dont on a déjà affronté (ou éconduit) le propriétaire aujourd'hui
  secretBase?: import('./secretBase').SecretBaseSave // base secrète du joueur (Émeraude) ; absent = pas de base
  roomDeco?: { group: number; index: number; deco: import('./secretBase').PlacedDeco[] } // poupées et coussins de la chambre (carte où l'on a utilisé l'ordinateur) ; absent = rien
  decorInv?: Record<number, number> // décorations possédées (numéro -> quantité, posées comprises)
  dewfordTrend?: import('./dewfordTrend').DewfordTrend // phrase à la mode de Myokara (Émeraude), tirée à la 1re lecture
  trainerTower?: import('./trainerTower').TowerState // Tour des Dresseurs (Île 7) : défi en cours, chronomètre, records, lots
  hill?: import('./trainerHill').HillState // Butte d'entraînement d'Émeraude : défi en cours, chronomètre, meilleurs temps
  tent?: import('./battleTent').TentState // Tente de combat de Poivressel : défi en cours, monstres loués, récompense
  tv?: import('./tvShows').TvSave // télé d'Émeraude : phrases, émissions en attente, reporters, chanson du barde
  dsFrontier?: import('./sinnohFrontier').DsFrontierSave // Sinnoh et Johto : série de la Zone de Combat et points
  daycare?: DaycareData // monstre gardés à la pension et oeuf en attente
  berries?: import('./berryTree').BerrySave // arbres à baies (Émeraude) : états et heure de la dernière mise à jour ; absent = pas encore lus
  duelPending?: import('./coop/duel').DuelEscrow // mise bloquée pendant un combat entre joueurs (rendue si on gagne)
  duelsDone?: string[] // combats entre joueurs déjà réglés (jamais deux fois)
  duelOutbox?: import('./coop/reconcile').DuelResultOut[] // résultats décidés par moi (autorité), en attente de l'accusé de l'invité
  tradesPending?: import('./coop/reconcile').TradeRecord[] // échanges entre joueurs en attente (séquestre / décision non accusée)
  tradesDone?: string[] // échanges entre joueurs terminés (« !tx » = annulés)
  hofClears?: number // nombre de sacres à la Ligue (poupées d'Olga)
  hallOfFame?: import('./coop/hallOfFame').HofEntry // 1re victoire sur la Ligue : équipe et temps de jeu (Panthéon coop)
}

export interface SaveLocation {
  group: number
  index: number
  x: number
  y: number
}

export interface SaveStatus {
  exists: boolean // un fichier de sauvegarde existe sur le disque
  dirty: boolean // la partie en cours a des changements non sauvegardés
  savedAt: string | null
  location: SaveLocation | null
  party: number // taille de l'équipe
  introDone: boolean
  girl?: boolean // héroïne choisie au discours d'ouverture (images du vélo Cross)
  pronoun?: import('./pronoun').Pronoun // choisi à part de l'apparence (Johto) ; absent = comme l'apparence
  rivalName?: string // nom du rival (discours d'ouverture ; à Johto : donné au policier)
  trainerName: string // nom choisi dans le jeu (discours du Prof.)
  dexCaught: number
  slotId: string // emplacement de sauvegarde actif
  random: RandomOptions | null // Random de la partie active (null = aucun)
  gameMode?: GameMode // mode figé dans la sauvegarde active
  lockedRules?: SaveData['lockedRules'] // Mode K.O. + Nuzlocke figés au début de la partie (Paramètres > Partie)
  battleRules?: BattleRules
  mega?: boolean
  region: Region // région de la partie active
}

// Une sauvegarde vue depuis le lanceur (choix de la partie).
export interface SlotSummary {
  id: string
  trainerName: string
  savedAt: string | null
  playSeconds: number
  badges: number
  dexCaught: number
  party: { dex: number; form?: number; shiny: boolean; level: number; name: string }[]
  introDone: boolean
  random: RandomOptions | null
  region: Region
  busy?: boolean // ouverte dans l'autre partie (mode 2J scindé) : ni jouable ni supprimable d'ici
}

// Sac de départ vide, comme dans le jeu (les objets viennent de l'histoire).
export const STARTER_ITEMS: Record<string, number> = {}

export function emptyStats(value: number): Stats {
  return { hp: value, atk: value, def: value, spa: value, spd: value, spe: value }
}

export function newSave(trainerName: string, region: Region = 'kanto'): SaveData {
  return { version: 1, region, gameMode: 'classic', money: START_MONEY, trainerName, shinyOdds: 8192, party: [], pc: emptyPc(), story: emptyScriptState(), items: { ...STARTER_ITEMS }, dex: { seen: [], caught: [] } }
}

export function calcStat(
  id: StatId,
  base: number,
  iv: number,
  ev: number,
  level: number,
  plus?: StatId,
  minus?: StatId
): number {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100)
  if (id === 'hp') return base === 1 ? 1 : core + level + 10
  const raw = core + 5
  if (plus === minus) return raw
  if (id === plus) return Math.floor(raw * 1.1)
  if (id === minus) return Math.floor(raw * 0.9)
  return raw
}
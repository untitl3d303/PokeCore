import type { DsShadow } from './dsStage'
import type { Puppet } from './mcss'
import type { StatusAnimKey } from './battleAnims'
export type StatusId = 'brn' | 'par' | 'slp' | 'frz' | 'psn' | 'tox'

export interface BattleMon {
  name: string
  level: number
  hp: number
  maxHp: number
  hpBar?: number // PV « à virgule » pendant la descente animée de la barre (affichage seulement)
  status?: StatusId
  dexNum?: number
  shiny?: boolean
  gender?: 'M' | 'F' // affiché ♂/♀ dans le cadre de PV
  look?: import('./monLook').MonLook // forme ou taches propres à cet individu
  natureRank?: number // rang de la nature (0-24, ordre du jeu) : mouvement d'entrée de dos (monstres du joueur)
  ball?: string // Ball d'envoi (Ball de capture)
  seals?: import('./sinnohSeals').PlacedSeal[] // Sinnoh et Johto : sceaux qui sortent de la Ball
  landed?: number // Sinnoh : change quand une attaque en deux tours est empêchée
  sub?: boolean // un leurre (Clonage) est à sa place
  expPct?: number // 0 à 1 : progression vers le niveau suivant (monstre du joueur)
}

export interface BattleMove {
  name: string
  pp: number
  maxPp: number
  disabled: boolean
  type: string // nom anglais du type, voir TYPE_FR
  mult?: number // efficacité contre l'adversaire actuel : 0, 0.25, 0.5, 1, 2, 4 (absent = attaque de statut)
  power?: number // puissance (0 = statut ou puissance variable)
  accuracy?: number // précision en % (0 = ne rate jamais)
  id?: string // identifiant Showdown (fiche de l’attaque)
}

// Couleurs des types (cases d'attaques).
export const TYPE_COLOR: Record<string, string> = {
  Normal: '#9099a1', Fire: '#ff9c54', Water: '#4d90d5', Electric: '#f3d23b', Grass: '#63bc5a', Ice: '#74cec0',
  Fighting: '#ce416b', Poison: '#ab6ac8', Ground: '#d97746', Flying: '#8fa8dd', Psychic: '#f97176', Bug: '#90c12c',
  Rock: '#c7b78b', Ghost: '#5269ac', Dragon: '#0a6dc4', Dark: '#5a5465', Steel: '#5a8ea1', Fairy: '#ec8fe6'
}

export function effectLabel(mult: number): string {
  if (mult === 0) return 'Aucun effet ×0'
  if (mult < 1) return `Peu efficace ×${mult === 0.5 ? '½' : '¼'}`
  if (mult === 1) return 'Neutre ×1'
  return `Super efficace ×${mult}`
}

// Un monstre de l'équipe du joueur, dans l'ordre actuel du combat.
// Balle du résumé d'équipe (image de la ROM : 0 normale, 1 vide, 2 statut, 3 K.O.).
export type TrayBall = 'ok' | 'empty' | 'status' | 'fainted'

/** Six balles, dans l'ordre de l'équipe : vide au-delà du dernier monstre. */
export function trayOf(team: { hp: number; status?: string }[]): TrayBall[] {
  return [...Array(6).keys()].map((i) => {
    const m = team[i]
    if (!m) return 'empty'
    if (m.hp <= 0) return 'fainted'
    return m.status ? 'status' : 'ok'
  })
}

export interface PartyMember {
  name: string
  level: number
  hp: number
  maxHp: number
  status?: StatusId
  active: boolean
  fainted: boolean
  dexNum?: number // pour l'icône dans la liste
  gender?: 'M' | 'F'
  look?: import('./monLook').MonLook
  moves?: { name: string; pp: number; maxPp: number }[] // attaques et PP (objets à PP)
  item?: boolean // tient un objet (petite icône de l'écran Équipe de la ROM)
  shiny?: boolean
  ally?: boolean // combat multi : monstre du partenaire (jamais proposé au joueur)
  sheet?: import('./dsSheet').MonSheet // Sinnoh : fiches RÉSUMÉ et CAPACITÉS
}

// Un événement de combat à jouer dans l'ordre : texte + effet visuel.
export type BattleFx = 'text' | 'enter' | 'move' | 'hit' | 'heal' | 'hp' | 'faint' | 'status' | 'stat' | 'swap' | 'rotate' | 'mega'
export type TriSlot = 0 | 1 | 2 // place d'un monstre de son côté (2 : combats triples et rotatifs de Blanc 2)
export interface BattleEvent {
  seq: number // numéro croissant : sert à ne jouer chaque événement qu'une fois
  fx: BattleFx
  side: 0 | 1 // 0 = joueur, 1 = adversaire
  slot?: TriSlot // combat double : place du monstre (0 = gauche, 1 = droite) ; absent = 0
  trio?: (BattleMon | null)[] // rotate : devant puis les deux en retrait
  targetSide?: 0 | 1 // move : côté de la cible (absent = l'autre côté)
  targetSlot?: TriSlot // move : place de la cible en double ; swap : nouvelle place
  text?: string
  frac?: number // PV restants (0 à 1) après l'événement (hit, heal, hp = la barre glisse sans coup ni soin : Balance)
  moveName?: string // nom de l'attaque (fx = move)
  moveType?: string
  failed?: boolean // move : attaque ratée / sans effet / protégée : pas d'animation
  moveNum?: number // numéro de l'attaque dans le jeu (table des animations de la ROM)
  crit?: boolean
  eff?: 1 | -1 // hit : super efficace (1) ou peu efficace (-1), pour le son
  status?: StatusId
  up?: boolean // stat : hausse ou baisse
  animArg?: number // stat : argument de l'animation « changement de stats » de la ROM (battleAnims.ts) ; absent = stat bloquée
  statusAnim?: StatusAnimKey // animation de statut de la ROM à jouer sur ce monstre
  sub?: boolean // le leurre apparaît (true) ou disparaît (false) sur ce monstre
  levelStats?: import('./levelStats').LevelStats // montée de niveau à Sinnoh : tableau des stats à montrer
  magnitude?: number // Ampleur : puissance tirée (4 à 10)
  becomes?: { dexNum: number; shiny: boolean; gender?: 'M' | 'F'; look?: import('./monLook').MonLook } // Morphing
  charge?: boolean // premier temps d'une attaque en deux tours (Vol, Tunnel...)
  ability?: { num: number; mon: string; side: 0 | 1 } // Blanc 2 : fenêtre de talent
  dsFx?: number // effet général Blanc 2 (battleAnims DS_FX), joué en mode « Blanc 2 uniquement »
  mon?: BattleMon // enter : le monstre qui arrive (PV comme dans le message du jeu)
  recallText?: string // enter (changement) : phrase de rappel (« X, reviens ! » ou « Le dresseur retire X ! »), texte de la ROM si possible
  recalled?: BattleMon // enter : seulement si le dresseur change volontairement de monstre : celui qui revient dans sa balle
  hold?: boolean // text : message à lire plus longtemps (refus d'une balle ou d'un objet)
}

export type BattleResult ='win' | 'lose' | 'flee' | 'caught' | 'draw' // draw : entre joueurs seulement

export interface BattleView {
  turn: number
  player: BattleMon | null
  foe: BattleMon | null
  moves: BattleMove[]
  party: PartyMember[]
  trapped?: boolean // piégé (Ligotage...) : changer de monstre est impossible
  mustSwitch: boolean // le monstre actif est K.O. : il faut en envoyer un autre
  canMega?: boolean // le monstre qui choisit peut méga-évoluer : bouton dans le choix d'attaque
  struggle?: boolean // plus aucun PP : ATTAQUE lance Lutte directement (Sac, changement et fuite restent possibles)
  log: string[]
  events: BattleEvent[] // derniers événements (les plus récents en dernier)
  result: BattleResult | null
  waiting: boolean
  balls: Record<string, number> // Balls disponibles (identifiant -> quantité)
  extraBalls?: { id: string; name: string; num: number }[] // Sinnoh : Balls en plus des quatre de base
  items?: { key: string; name: string; count: number; target?: boolean; revive?: boolean; num?: number; pp?: 'one' | 'all' }[] // objets de combat du sac (Attaque +, poupée...) ; target : se donne à un monstre choisi (Potion, Rappel) ; pp : rend des PP à une attaque choisie ou à toutes
  wild: boolean // combat sauvage : la capture est possible
  tray?: { player: TrayBall[]; foe: TrayBall[] } // combats de dresseurs : balles du résumé d'équipe affichées à l'entrée
  captureAnim?: CaptureAnim // lancer de balle à animer (un nouvel id = un nouveau lancer)
  learnPrompt?: LearnPrompt // un monstre veut apprendre une attaque mais en connaît déjà 4
  askSwitch?: { trainer: string; next: string; picking: boolean } // dresseur : « Voulez-vous changer de monstre ? » avant qu'il envoie le suivant
  // Combat double : deux monstres de chaque côté (player/foe = place 0, player2/foe2 = place 1).
  doubles?: boolean
  partner?: boolean // combat multi : un dresseur partenaire (Pierre) se bat avec le joueur
  partnerPic?: number // pseudo-numéro de dresseur : partenaire sans image de dos, montré de face (Tour de Combat)
  player2?: BattleMon | null
  foe2?: BattleMon | null
  choosing?: TriSlot // place du monstre du joueur qui choisit son action
  // Blanc 2 : combat triple (avec doubles) et rotatif (simple, `reserve` = les deux monstres en retrait).
  triple?: boolean
  rotation?: boolean
  player3?: BattleMon | null
  foe3?: BattleMon | null
  canShift?: boolean // « Dépl. » : le monstre d'un bout peut aller au centre
  reserve?: ({ slot: 1 | 2; name: string; moves: BattleMove[] } | null)[]
  targetPrompt?: TargetPrompt // l'attaque choisie demande une cible
  safari?: { balls: number; menu: string[]; player: string; acts?: SafariAct[]; blocks?: number; blockLabels?: string[] } // Parc Safari : pas de monstre du joueur, menu des libellés de la ROM ; acts = actions dans l ordre du menu (Hoenn : BALL / bloc / APPROCHER / FUITE ; absent = Kanto BALL / APPAT / PIERRE / FUITE), blocks = blocs en réserve, blockLabels = leur nom et niveau (choix du bloc à lancer)
}

export type SafariAct = 'ball' | 'bait' | 'rock' | 'run' | 'block' | 'near'

// Choix de la cible d'une attaque en combat double.
export interface TargetPrompt {
  move: string
  three?: boolean // Blanc 2, combat triple : grille de trois colonnes
  options: { label: string; side: 0 | 1; slot: TriSlot }[] // réponse : { type: 'target', index } dans cette liste
}

export interface CaptureAnim {
  id: number
  ball: string
  shakes: number // secousses avant le résultat (0 à 3)
  caught: boolean
  text?: string // phrase du lancer lue dans la ROM jouée (Platine)
  after?: boolean // lancée une fois les événements en attente joués (capture guidée : la Ball vient après les attaques)
  failText?: string // balle ratée : « Il s'est libéré ! », affiché après l'animation, avant le tour adverse
}

// Demande « oublier une attaque pour en apprendre une nouvelle ? ».
export interface LearnPrompt {
  /** Écran DS : la créature et sa fiche, les quatre attaques puis la nouvelle. */
  ds?: { name: string; gender?: 'M' | 'F'; level: number; dexNum: number; form?: number; sheet: import('./dsSheet').MonSheet }
  mon: string // nom affiché du monstre
  move: string // attaque à apprendre
  known: string[] // les 4 attaques actuelles
  ids?: string[] // identifiants Showdown : les quatre connues puis la nouvelle (fiche de l’attaque)
  moves?: import('./moveLearn').MoveLearnMove[] // Unys : les quatre connues puis la nouvelle
}

export type BattleAction =
  | { type: 'move'; index: number; rotate?: 1 | 2; mega?: boolean } // rotate : le monstre de cette place passe devant d'abord
  | { type: 'shift' } // combat triple : aller au centre
  | { type: 'switch'; index: number } // index dans view.party
  | { type: 'run' }
  | { type: 'bag' }
  | { type: 'askSwitch'; yes: boolean } // réponse à askSwitch (oui = choisir un monstre, non = continuer)
  | { type: 'learn'; forget: number } // réponse à learnPrompt : n° (0 à 3) de l'attaque à oublier, -1 = ne pas apprendre
  | { type: 'item'; key: string; target?: number; move?: number } // objet du sac (clé « item:75 ») ; target : index dans view.party ; move : attaque qui reçoit les PP
  | { type: 'ball'; ball: string } // lancer une Ball (identifiant Showdown : Ball, greatball...)
  | { type: 'target'; index: number } // combat double : cible choisie dans targetPrompt.options (-1 = retour)
  | { type: 'safari'; act: SafariAct; slot?: number } // Parc Safari ; slot = rang du bloc lancé dans le Coffret (Hoenn)

export interface BattleSprites {
  front: string | null
  back: string | null
  frontY?: number // décalage vertical de la ROM (face)
  backY?: number // décalage vertical de la ROM (dos)
  frontSize?: number // côté de l'image en pixels (64 si absent) ; plus grand pour certaines images de la ROM DS
  backSize?: number
  frontPuppet?: PuppetSprite // animé et placé comme sur DS (images de Blanc 2 pour tous)
  backPuppet?: PuppetSprite
  gen4?: import('./gen4Scene').G4Mon // Sinnoh : images entières et places de la scène DS
  anim?: import('./monAnim').MonAnims // Émeraude : entrée animée
}

// Monstre animé : feuille de pièces (PNG) + mannequin ; (x, y) = place de son origine dans l'image fixe.
export interface PuppetSprite {
  parts: string
  puppet: Puppet
  x: number
  y: number
  shadow: DsShadow | null
}

// État d'un monstre du joueur à la fin du combat, à écrire dans la sauvegarde.
export interface PartyResult {
  uid: string
  hp: number
  status?: StatusId
  pp: number[]
  exp?: number // expérience gagnée pendant le combat (total)
  level?: number
  moves?: string[] // attaques (identifiants Showdown) si elles ont changé
}

export const TYPE_FR: Record<string, string> = {
  Normal: 'Normal',
  Fighting: 'Combat',
  Flying: 'Vol',
  Poison: 'Poison',
  Ground: 'Sol',
  Rock: 'Roche',
  Bug: 'Insecte',
  Ghost: 'Spectre',
  Steel: 'Acier',
  Fire: 'Feu',
  Water: 'Eau',
  Grass: 'Plante',
  Electric: 'Électrik',
  Psychic: 'Psy',
  Ice: 'Glace',
  Dragon: 'Dragon',
  Dark: 'Ténèbres',
  Fairy: 'Fée'
}

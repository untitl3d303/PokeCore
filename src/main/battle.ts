import { newForme, restoreOtherTrainer, withMega } from './battleMega'
import { isMegaKey } from '@shared/mega'
import { BattleStreams, Teams, type ID } from '@pkmn/sim'
import { battleWeatherOf } from '@shared/weather'
import { dsBattleWeather } from '@shared/johtoWeather'
import { unysBattleWeather } from '@shared/unysWeather'
import type {
  BattleAction,
  BattleEvent,
  BattleMon,
  BattleResult,
  BattleView,
  PartyMember,
  PartyResult,
  StatusId, TriSlot } from '@shared/battle'
import { trayOf } from '@shared/battle'
import type { GrowthData } from '@shared/growth'
import { expProgress } from '@shared/exp'
import { monLook, type MonLook } from '@shared/monLook'
import type { StoredMon } from '@shared/mon'
import { pickFoeMove, type AiMove, type DifficultyInfo } from '@shared/difficulty'
import { applyItem, BATTLE_ITEMS, ITEM_EFFECTS, itemNumber, PP_ITEMS } from '@shared/itemUse'
import { FOE_ITEMS,bestReplacement, decideFoeAction, itemCures } from '@shared/trainerAi'
import { buildFoeContext } from './battleFoe'
import { PalaceFlags, palaceMove } from './battlePalace'
import { palaceDoublesCommand } from './battlePalaceDoubles'
import { installArena } from './battleArena'
import type { PalaceTable } from '@shared/palace'
import { chooseAiMove, type AiSetup } from './battleAi'
import { smartChoice, switchThreat } from './battleAiSmart'
import { fillText, fillTrainerText, type BattleTexts } from '@shared/battleTexts'
import { throwBall } from './battleCatch'
import { EXTRA_BALLS, type BallContext } from '@shared/balls'
import { unysBaseExp, unysScaledExp } from '@shared/unysBattle'
import type { RoamerFlight } from './roamerBattle'
import { giveExp, mergeRewards, type RewardIo } from './battleExp'
import { baseExp, ExpLedger } from './battleReward'
import { levelUpSim, syncSimMoves } from './battleLevelUp'
import { translateLine } from './battleText'
import { ultraLine } from './battleUltraLines'
import { dsLine } from './battleDsLines'
import { itemFromDs } from '@shared/sinnohItems'
import { refusal } from './battleRefusal'
import { AbilityTrail } from './battleAbility'
import { msg } from './gameLang'
import { DS_FX, dsFxFor, statAnimArg, statusAnimFor } from '@shared/battleAnims'
import { collectSide, orderParty, restoreSide, toSet } from './battleSetup'
import { gameDex, regionFormat, regionGen, rulesGen } from './gameData'
import { adaptMon } from './rulesAdapt'
import { closeFailedEvents, ds4Fixes } from './battleGen4'
import type { SimMon } from './simTypes'
import { tr } from '@shared/lang/tr'
import { ownerOfUid, type Owner } from '@shared/twoTrainers'
import { installTwoTrainers } from './battleTwo'
import { partnerPick } from './battlePartner'
import { healAfterPartner } from './sinnohHeal'
import { sinnohChoice } from './sinnohAi'
import { isDsPlay, isUnys } from './sinnohPlay'
import { unysObey } from './unysObey'
import { unysTeamLeft } from './unysTeamLeft'
import { MoveExtras } from './sinnohMoveExtras'
import { monSheet } from './sinnohSheet'
import { natureRank } from './battlePalace'
import { X_ITEMS } from '@shared/trainerAi'
import { ChoiceQueue, defaultLoc, foeDoublesCommand, needsTarget, orderPartyDoubles, targetOptions, type Slot, type TargetOption } from './battleDoubles'
import { isEmptyPlace, TRIPLE_FORMAT, TRIPLE_SLOTS, tripleDefaultLoc, tripleFoeCommand, tripleOptions, triplePlayerTeam } from './unysTriple'
import { foeRotation, installRotation, refreshMoves, RESERVES, rotate } from './unysRotation'

const PLAYER_NAME = 'Joueur'
const FOE_NAME = 'Sauvage'

interface RequestMove {
  move: string
  id?: string
  pp?: number
  maxpp?: number
  disabled?: boolean
  target?: string
}

interface RequestMon {
  ident: string
  details: string
  condition: string
  active: boolean
  item?: string // objet tenu (identifiant Showdown, vide = rien)
}

interface Request {
  wait?: boolean
  forceSwitch?: boolean[]
  active?: { moves: RequestMove[]; trapped?: boolean }[]
  side?: { pokemon: RequestMon[] }
}

function parseRequest(chunk: string): Request | null {
  for (const line of chunk.split('\n')) {
    if (!line.startsWith('|request|')) continue
    try {
      return JSON.parse(line.slice('|request|'.length)) as Request
    } catch {
      return null
    }
  }
  return null
}

// Attaque imposée par Showdown : une seule entrée sans PP (attaque verrouillée — Danse-Fleur, Mania, Colère, Roulade,
// Lance-Soleil/Vol/Tunnel en charge, Patience —, « recharge » après Ultralaser, ou Lutte). Seul « move 1 » est accepté.
export function forcedMove(moves: RequestMove[]): boolean {
  return moves.length === 1 && moves[0].pp === undefined
}

// Plus aucun PP : Showdown ne propose que Lutte. Le joueur garde son menu (Sac, changement, fuite), comme le jeu.
export function onlyStruggle(moves: RequestMove[]): boolean {
  return forcedMove(moves) && (moves[0].id ?? '') === 'struggle'
}

// Attaque choisissable : ni entravée (Entrave), ni sans PP.
export function moveUsable(m: RequestMove | undefined): boolean {
  return !!m && !m.disabled && (m.pp ?? 1) > 0
}

// `pick` s'il est valide, sinon la première attaque choisissable ; -1 s'il n'y en a aucune (envoyer « default »).
export function validPick(moves: RequestMove[], pick: number): number {
  if (forcedMove(moves)) return 0
  if (moveUsable(moves[pick])) return pick
  return moves.findIndex(moveUsable)
}

interface Meta {
  label: string
  dexNum: number
  shiny: boolean
  gender?: 'M' | 'F'
  look?: MonLook // forme ou taches
  species?: string // forme du départ (nom du simulateur)
  ball?: string // Ball d'envoi
  seals?: BattleMon['seals']
  expPct: number
  rate: number // courbe de croissance
  ally?: boolean
}

// lignes Showdown qui indiquent que l'attaque qui vient d'être annoncée n'a rien fait
export const MOVE_FAIL_KINDS = new Set(['-miss', '-fail', '-immune', '-notarget'])

function parseMember(m: RequestMon, label: (uid: string) => string, meta?: Map<string, Meta>): PartyMember {
  const uid = m.ident.slice(m.ident.indexOf(':') + 2)
  const level = /L(\d+)/.exec(m.details)
  const cond = /^(\d+)(?:\/(\d+))?(?: (\w+))?/.exec(m.condition)
  const fainted = m.condition.includes('fnt')
  const status = cond?.[3] && cond[3] !== 'fnt' ? (cond[3] as StatusId) : undefined
  return {
    name: label(uid),
    level: level ? Number(level[1]) : 100, // Showdown omet ", L100"
    hp: fainted ? 0 : Number(cond?.[1] ?? 0),
    maxHp: Number(cond?.[2] ?? 1),
    status,
    active: m.active,
    fainted,
    dexNum: meta?.get(uid)?.dexNum,
    shiny: meta?.get(uid)?.shiny,
    gender: meta?.get(uid)?.gender,
    look: meta?.get(uid)?.look,
    ...(m.item ? { item: true } : {}),
    ...(meta?.get(uid)?.ally ? { ally: true } : {})
  }
}

const MULTI_EXP = 'item:182' // « Multi Exp » dans la ROM FR (vérifié dans names.json)
const LUCKY_EGG = ['item:197', 'luckyegg'] // Oeuf Chance, compté à Sinnoh et Johto

// Attente du contrôleur de Timmy entre deux actions (B_WAIT_TIME_LONG = 64 images à 60 par seconde).
const WALLY_WAIT_MS = Math.round((64 * 1000) / 60)

export class BattleSession {
  private core = new BattleStreams.BattleStream()
  private streams = BattleStreams.getPlayerStreams(this.core)
  private meta = new Map<string, Meta>()
  private extras = new MoveExtras()
  private finished = false
  private escapeAttempts = 0
  private animId = 0
  private party: StoredMon[] = []
  private foe: StoredMon | null = null
  private foes: StoredMon[] = [] // équipe adverse (un seul monstre sauvage, plusieurs pour un dresseur)
  trainerName = '' // vide = combat sauvage
  prizeMoney = 0 // argent gagné si on bat ce dresseur
  private growth: GrowthData | null = null
  private ledger = new ExpLedger() // expérience gagnée à chaque K.O. adverse (battleReward.ts)
  private rewarding = false
  private expQueue: Promise<void> = Promise.resolve() // expérience donnée à chaque K.O. adverse, dans l'ordre
  private work = new Map<string, StoredMon>() // monstres qui ont gagné de l'expérience (niveau, attaques) pendant ce combat
  private lastHit = '' // dernière cible touchée par une attaque (Pose Spore : endormissement sans « [from] » dans Showdown gen 3)
  private learnResolve: ((forget: number) => void) | null = null
  private view: BattleView = {
    turn: 0,
    player: null,
    foe: null,
    moves: [],
    party: [],
    mustSwitch: false,
    log: [],
    events: [],
    result: null,
    waiting: true,
    balls: {},
    wild: true
  }
  // Réglages de la capture : taux par numéro d'espèce (ROM), dresseur, hasard (injectable pour les tests).
  catchRates: number[] | null = null
  ballContext: BallContext | null = null // {#Ball}s en plus des quatre de base et leurs taux
  noCatch = false // combat scripté non capturable (special 342 : Ossatueur de la Tour de Lavanville)
  roamer: RoamerFlight | null = null // monstre errant de Kanto : il fuit (roamerBattle.ts)
  // 1er combat d'Émeraude (BATTLE_TYPE_FIRST_BATTLE, après le sac du Prof. Seko) : fuite refusée (texte de la ROM),
  // pas de coup critique, et l'adversaire s'enfuit quand mon monstre tombe à 20 % de ses PV ou moins (script d'IA AI_FirstBattle)
  firstBattle = false
  // Capture guidée de Timmy (Émeraude, BATTLE_TYPE_WALLY_TUTORIAL) : le combat se joue seul comme le contrôleur de Timmy
  // (attaque 1 pendant attackTurns tours, rappel, « Tu lances une balle... », Poké Ball : 3 secousses, capture sûre).
  // Pas de coup critique ; le monstre attrapé est à Timmy (rien n'est donné au joueur).
  wally: { attackTurns: number } | null = null
  private wallyTurns = 0
  noMega = false // lieu aux règles fixes (Tours, Zone de Combat, Arène, équipes louées) : jamais de Méga
  private wantMega = false
  fieldWeather = 0 // météo du terrain au lancement (numéros de shared/weather) : pluie / sable / sécheresse en combat
  // Nuzlocke / Mode K.O. (src/main/nuzlocke.ts) : raison du refus d'une balle ou d'un objet (null = permis)
  rule: ((kind: 'ball' | 'item', key: string) => string | null) | null = null
  noExpShare = false // Nuzlocke : Multi Exp sans effet
  noExp = false // monstres loués (Tente de combat) : pas d'expérience
  tied = false // fini sur un double K.O. (Dôme de Combat : la tête de série départage)
  lastMoves: { mine?: string; theirs?: string } = {} // dernières attaques (tableau du Dôme)
  setMode = false // Nuzlocke mode Set : pas de « changer de monstre ? » quand le dresseur envoie le suivant
  trainer = ''
  aiSkill = 0 // IA de secours (sans données de la ROM) : chance que l'adversaire joue sa meilleure attaque
  trainerLabel = '' // « Classe Nom » du dresseur adverse (textes de la ROM)
  // Émeraude : deux dresseurs simples voient le joueur ensemble. Chaque monstre adverse garde son dresseur (owners : uid -> 0 gauche / 1 droite).
  two: { owners: Map<string, Owner>; labels: [string, string]; aiB: AiSetup | null } | null = null
  // Combat multi avec un partenaire (Pierre, Centre spatial d'Algatia) : ses monstres sont dans l'équipe du simulateur à la 2e place
  // du terrain, choisis par l'IA ; jamais d'expérience ni de sauvegarde pour eux.
  partner: { mons: StoredMon[]; name: string; intro?: string; pic?: number } | null = null // pic : partenaire montré de face (Tour, multi)
  texts: BattleTexts | null = null // phrases de combat de dresseur lues dans la ROM
  opening?: (battle: NonNullable<BattleStreams.BattleStream['battle']>, foes: StoredMon[]) => void // Arcade : effet de la roulette
  aiSetup: AiSetup | null = null // IA d'origine du jeu (scripts de la ROM) : null = IA de secours
  rng: () => number = Math.random
  // Dresseur adverse : objets restants (numéros de la ROM), noms d'objets, difficulté (changements et soins).
  foeItems: number[] = []
  itemNames: string[] = []
  difficulty: DifficultyInfo | null = null
  private lastFoeSwitchTurn = -99
  private foeSwitches = 0
  private beforeFoeAction: (() => void) | null = null
  private suppressRecharge = false
  // Tente de Vergazon (style Palais) : table des chances par nature ; les deux camps choisissent seuls leur attaque
  palace: PalaceTable | null = null
  private palaceFlags = new PalaceFlags()
  // Tente d'Autéquia (style Arène de combat) : 3 tours par paire, jugement de l'arbitre, ni changement ni objet (battleArena.ts)
  arena = false
  private voluntarySwitch: { recalled: BattleMon | null; text: string } | null = null
  // Combat double (battleDoubles.ts) : demandé par le dresseur, confirmé au départ (2 monstres valides de chaque côté).
  doubles = false
  wildPair = false // Unys, herbe sombre : deux monstres sauvages, capture possible quand il n'en reste qu'un
  shape?: 'triple' | 'rotation' // Blanc 2 : combat à trois (dresseur dont la fiche le dit)
  private foeHeld: Request | null = null // rotatif : demande de l'adversaire, jouée quand le joueur a choisi
  private heldCommand: string | null = null
  private rotateTo: 0 | 1 | 2 = 0
  private queue = new ChoiceQueue()
  private curSlot: TriSlot = 0 // place du monstre du joueur qui choisit
  private pendingMove: { index: number; options: (Omit<TargetOption, 'slot'> & { slot: TriSlot })[] } | null = null

  constructor(
    private onUpdate: (v: BattleView) => void,
    private onFinish: (result: BattleResult, party: PartyResult[], captured?: StoredMon) => void = () => undefined
  ) {}

  // Balle ou objet interdit par les règles : la raison s'affiche dans le combat, rien n'est consommé.
  refuse(kind: 'ball' | 'item', key: string): boolean {
    const why = this.rule?.(kind, key) ?? null
    if (!why || this.finished) return false
    this.pushLog(why)
    // message seul dans la boîte du combat (menu caché le temps de le lire), puis retour au choix
    this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 0, text: why, hold: true })
    this.emit()
    return true
  }

  // Petite phrase ajoutée au journal du combat (ex. « Zone déjà prise »).
  notice(text: string): void {
    if (!text || this.finished) return
    this.pushLog(text)
    this.emit()
  }

  setBalls(balls: Record<string, number>): void {
    this.view.balls = { ...balls }
    if (this.ballContext) this.view.extraBalls = Object.entries(EXTRA_BALLS).filter(([id]) => (balls[id] ?? 0) > 0).map(([id, num]) => ({ id, num, name: this.itemNames[num] || id }))
    this.view.items = Object.entries(balls)
      .map(([key, count]) => ({ key, count, num: itemNumber(key) ?? -1 }))
      .filter((e) => e.count > 0 && (e.num in BATTLE_ITEMS || e.num in ITEM_EFFECTS || e.num in PP_ITEMS))
      .sort((a, b) => a.num - b.num)
      .map((e) => ({ key: e.key, count: e.count, name: this.itemNames[e.num] || e.key, num: e.num, target: e.num in ITEM_EFFECTS || e.num in PP_ITEMS, revive: Boolean(ITEM_EFFECTS[e.num]?.revive), ...(PP_ITEMS[e.num] ? { pp: PP_ITEMS[e.num].all ? ('all' as const) : ('one' as const) } : {}) }))
    if (!this.finished) this.emit()
  }

  // Objet de combat : applique l'effet et prend le tour. Renvoie faux (rien consommé) s'il n'aurait aucun effet.
  // target : index dans view.party (= ordre de l'équipe du simulateur) ; absent = monstre au combat.
  // move : attaque qui reçoit les PP (Huile).
  useItem(key: string, target?: number, move?: number): boolean {
    const n = itemNumber(key)
    const battle = this.core.battle
    const slot = this.view.doubles ? this.curSlot : 0
    const mine = battle?.sides[0].active[slot]
    const effect = n === null ? undefined : ITEM_EFFECTS[n]
    const ppItem = n === null ? undefined : PP_ITEMS[n]
    if (ppItem && battle && mine && !this.view.mustSwitch) {
      const mon = target === undefined ? mine : battle.sides[0].pokemon[target]
      const all = mon?.baseMoveSlots ?? []
      const low = (ppItem.all ? all : all.filter((_, i) => i === move)).filter((s) => s.pp < s.maxpp)
      if (!low.length) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      for (const s of low) s.pp = Math.min(s.maxpp, s.pp + ppItem.amount)
      this.pushLog(msg().ppRestored)
      mine.addVolatile('mustrecharge')
      this.commit('move 1')
      return true
    }
    if (effect && battle && mine && !this.view.mustSwitch) {
      // potion, rappel ou soin de statut sur un monstre de l'équipe (au combat ou non)
      const mon = target === undefined ? mine : battle.sides[0].pokemon[target]
      if (!mon) return false
      const res = applyItem(effect, { hp: mon.fainted ? 0 : mon.hp, maxHp: mon.maxhp, status: mon.fainted || !mon.status ? undefined : String(mon.status) })
      if (!res) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      const who = this.label(mon.name)
      if (mon.fainted) {
        // Rappel : relevé sur le banc (comme Revival Blessing dans le simulateur)
        mon.fainted = false
        mon.faintQueued = false
        mon.status = ''
        mon.hp = res.hp
        this.ledger.playerRevived(mon.name)
        this.pushLog(msg().revived(who))
      } else {
        if (res.hp !== mon.hp) {
          mon.hp = res.hp
          const at = battle.sides[0].active.indexOf(mon)
          if (at >= 0) this.view.events.push({ seq: ++this.eventSeq, fx: 'heal', side: 0, slot: at > 0 ? (at as TriSlot) : 0, frac: mon.hp / Math.max(1, mon.maxhp) })
        }
        if (mon.status && !res.status) {
          mon.clearStatus()
          // l'icône de statut du cadre disparaît aussi pendant la lecture du tour
          const at = battle.sides[0].active.indexOf(mon)
          if (at >= 0) this.view.events.push({ seq: ++this.eventSeq, fx: 'status', side: 0, slot: at > 0 ? (at as TriSlot) : 0, status: undefined })
        }
        this.pushLog(msg().healed(who))
      }
      // met la liste à jour tout de suite (PV, K.O.) : la prochaine demande du simulateur la réécrira
      const pm = target === undefined ? this.view.party.find((p) => p.active) : this.view.party[target]
      if (pm) Object.assign(pm, { hp: mon.hp, fainted: false, status: res.status as StatusId | undefined })
      mine.addVolatile('mustrecharge')
      this.commit('move 1')
      return true
    }
    const kind = n === null ? undefined : BATTLE_ITEMS[n]
    if (!kind || !battle || !mine || this.view.mustSwitch) return false
    const who = this.label(mine.name)
    if ('doll' in kind) {
      if (!this.view.wild) {
        this.pushLog(msg().dollTrainer)
        this.emit()
        return false
      }
      this.pushLog(msg().doll)
      this.end('flee')
      return true
    }
    if ('volatile' in kind) {
      if (!mine.volatiles[kind.volatile]) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      mine.removeVolatile(kind.volatile)
      this.pushLog(msg().unconfused(who))
    } else if ('boost' in kind) {
      if (mine.boosts[kind.boost] >= 6) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      battle.boost({ [kind.boost]: 1 }, mine, mine)
    } else if ('crit' in kind) {
      if (mine.volatiles['focusenergy']) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      mine.addVolatile('focusenergy')
      this.pushLog(msg().pumped(who))
    } else {
      if (battle.sides[0].sideConditions['mist']) {
        this.pushLog(msg().noEffect)
        this.emit()
        return false
      }
      battle.sides[0].addSideCondition('mist', mine)
      this.pushLog(msg().mist)
    }
    mine.addVolatile('mustrecharge')
    this.commit('move 1')
    return true
  }

  // Vrai si le joueur peut agir maintenant (utile avant de consommer une balle).
  // Deux sauvages debout : pas de lancer, la {#Ball} reste dans le Sac.
  twoStanding(): boolean {
    return this.wildPair && !!this.view.doubles && (this.core.battle?.sides[1].active.filter((m) => m && !m.fainted).length ?? 0) > 1
  }

  canAct(): boolean {
    return !this.finished && !this.view.waiting && !this.view.mustSwitch
  }

  getView(): BattleView {
    return this.view
  }

  private label(uid: string): string {
    return this.meta.get(uid)?.label ?? uid
  }

  private labelOfTag(tag: string): string {
    return this.label(tag.slice(tag.indexOf(':') + 2))
  }

  private activeMon(side: 0 | 1, slot: TriSlot = 0): BattleMon | null {
    const a = this.core.battle?.sides[side].active[slot]
    return a && !isEmptyPlace(a.name) ? this.monView(a, side) : null
  }

  private monView(a: SimMon, side: 0 | 1): BattleMon {
    const m = this.meta.get(a.name)
    const form = this.extras.form(a.name)
    return {
      name: m?.label ?? a.name,
      level: a.level,
      hp: a.hp,
      maxHp: a.maxhp,
      status: a.status ? (String(a.status) as StatusId) : undefined,
      dexNum: m?.dexNum,
      shiny: m?.shiny,
      gender: m?.gender,
      look: this.formeLook(a),
      natureRank: side === 0 ? natureRank(a.set?.nature) : undefined,
      ball: m?.ball,
      seals: m?.seals,
      sub: a.volatiles.substitute ? true : undefined,
      expPct: side === 0 ? m?.expPct : undefined,
      ...form
    }
  }

  private formeLook(a: SimMon): MonLook | undefined {
    const m = this.meta.get(a.name)
    const forme = newForme(a.species.id, m?.species)
    return forme ? { ...m?.look, forme } : m?.look
  }

  /** adversaire : sa Méga dès que possible */
  private foeWrite(cmd: string): void {
    void this.streams.p2.write(withMega(cmd, this.core.battle?.sides[1], () => !this.suppressRecharge))
  }

  // Sinnoh : fiches des écrans RÉSUMÉ et CAPACITÉS
  private sheets(mons: RequestMon[]): void {
    const sim = this.core.battle?.sides[0]?.pokemon ?? []
    mons.forEach((m, i) => {
      const uid = m.ident.slice(m.ident.indexOf(':') + 2)
      const mon = sim.find((p) => p.name === uid)
      const member = this.view.party[i]
      if (mon && member)
        member.sheet = monSheet(m, member, mon.getTypes(), mon.baseMoveSlots, this.meta.get(uid), (id) => this.dsItemName(id))
    })
  }

  // Sinnoh : nom d'un objet du simulateur (numéroté comme la console DS) dans la langue de la ROM
  private dsItemName(id: string): string {
    const it = gameDex.items.get(id)
    return this.itemNames[itemFromDs(it.num)] || it.name || id
  }

  private emit(): void {
    // PP de l'équipe, pour choisir l'attaque qui reçoit une Huile
    if (this.view.items?.some((i) => i.pp)) {
      const mine = this.core.battle?.sides[0]?.pokemon ?? []
      this.view.party.forEach((p, i) => (p.moves = mine[i]?.baseMoveSlots.map((s) => ({ name: s.move, pp: s.pp, maxPp: s.maxpp }))))
    }
    this.view.canMega = !this.view.mustSwitch && !this.view.waiting && !!this.core.battle?.sides[0].active[this.curSlot]?.canMegaEvo
    this.view.player = this.activeMon(0)
    this.view.foe = this.activeMon(1)
    if (this.view.doubles) {
      this.view.player2 = this.activeMon(0, 1)
      this.view.foe2 = this.activeMon(1, 1)
    }
    if (this.view.triple) {
      this.view.player3 = this.activeMon(0, 2)
      this.view.foe3 = this.activeMon(1, 2)
    }
    this.onUpdate({
      ...this.view,
      log: [...this.view.log],
      events: [...this.view.events],
      moves: [...this.view.moves],
      party: [...this.view.party]
    })
  }

  // « X, reviens ! » : 4 phrases de la ROM selon les PV restants (seuils reconstitués)
  private playerRecallText(m: BattleMon): string {
    const r = m.hp / Math.max(1, m.maxHp)
    const tpl = this.texts?.recall
    if (!tpl || tpl.length < 4) return msg().comeBack(m.name)
    return fillText(tpl[r > 0.8 ? 3 : r > 0.5 ? 2 : r > 0.25 ? 1 : 0], { mon: m.name })
  }

  private pushLog(text: string): void {
    this.view.log.push(text)
    if (this.view.log.length > 60) this.view.log.shift()
  }

  private end(result: BattleResult, work = this.work, captured?: StoredMon): void {
    if (this.finished) return
    this.finished = true
    this.view.result = result
    this.view.moves = []
    this.view.choosing = undefined
    this.view.targetPrompt = undefined
    this.view.mustSwitch = false
    this.view.waiting = false
    this.emit()
    const battle = this.core.battle
    const mons = mergeRewards(battle ? collectSide(battle, 0).filter((m) => !isEmptyPlace(m.uid)) : [], work)
    // à Sinnoh, l'équipe est soignée après un combat à deux (à Unys : seulement si le partenaire suit, unysPairHeal)
    if (this.partner && isDsPlay() && !isUnys()) healAfterPartner(mons, this.party)
    this.onFinish(result, mons, captured)
  }

  private handleLine(line: string): void {
    const parts = line.split('|')
    // objet du dresseur : il agit avant la première action du tour ; le « repos » qui sert à passer son tour est caché
    if (this.beforeFoeAction && ['move', 'cant', 'switch', 'drag'].includes(parts[1])) {
      const f = this.beforeFoeAction
      this.beforeFoeAction = null
      f()
    }
    if (this.suppressRecharge && parts[1] === 'cant' && parts[3] === 'recharge' && parts[2]?.startsWith('p2')) {
      this.suppressRecharge = false
      return
    }
    if (parts[1] === 'arena') {
      // jugement de l'arbitre (battleArena.ts) : texte à sa place dans la lecture
      const text = parts.slice(2).join('|')
      this.pushLog(text)
      this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 1, text })
      return
    }
    if (parts[1] === 'swap' || parts[1] === '-rotate' || parts[1] === '-trio') return this.multiLine(parts)
    if (parts[1] === 'move' && parts[3]) this.lastMoves[parts[2]?.startsWith('p1') ? 'mine' : 'theirs'] = parts[3].toLowerCase().replace(/[^a-z0-9]/g, '')
    if (parts[1] === 'turn') {
      this.suppressRecharge = false
      this.beforeFoeAction = null
      this.view.turn = Number(parts[2])
    } else if (parts[1] === 'win') {
      if (parts[2] === PLAYER_NAME) void this.victory()
      else void this.defeat()
      return
    } else if (parts[1] === 'tie') {
      this.tied = true
      void this.defeat() // derniers monstres des deux côtés K.O. ensemble : plus personne pour se battre, c'est perdu (comme le jeu)
      return
    }
    this.track(parts)
    if (parts[1] === 'switch' && parts[2]?.startsWith('p1')) {
      // le monstre du joueur entre aussi dans la lecture visuelle (sinon son sprite disparaît pendant les animations)
      this.pushEvent(parts, this.translate(parts))
    } else if (parts[1] !== 'turn') {
      const text = this.translate(parts)
      if (text) this.pushLog(text)
      this.pushEvent(parts, text)
    }
  }

  // Combats à trois : déplacement vers le centre et rotation (le simulateur ne fait que le premier).
  private multiLine(parts: string[]): void {
    const tag = parts[2] ?? ''
    const side: 0 | 1 = tag.startsWith('p1') ? 0 : 1
    const battle = this.core.battle
    if (!battle) return
    const trio = (): (BattleMon | null)[] => [0, 1, 2].map((k) => (battle.sides[side].pokemon[k] ? this.monView(battle.sides[side].pokemon[k], side) : null))
    if (parts[1] === '-trio') {
      this.view.events.push({ seq: ++this.eventSeq, fx: 'rotate', side, trio: trio() })
      return
    }
    const uid = tag.slice(tag.indexOf(': ') + 2)
    if (isEmptyPlace(uid)) return
    const name = this.label(uid)
    if (parts[1] === '-rotate') {
      this.ledger.switchIn(tag.slice(0, 3), uid)
      const line = this.texts?.rotated?.[Number(parts[parts.length - 1]) - 1]
      const who = side === 0 ? this.trainer || 'Red' : this.trainerLabel || this.trainerName
      const text = line ? fillTrainerText(line, who) : tr(`${name} passe devant !`, `${name} rotates to the front!`)
      this.pushLog(text)
      this.view.events.push({ seq: ++this.eventSeq, fx: 'rotate', side, trio: trio(), text })
      return
    }
    const from = (tag.charCodeAt(2) - 97) as TriSlot
    const to = Number(parts[3]) as TriSlot
    battle.sides[side].active.forEach((m, i) => m && this.ledger.placed(`p${side + 1}${'abc'[i]}`, m.name))
    const silent = parts.includes('[silent]')
    const moved = this.texts?.shifted?.[side === 0 ? 0 : this.trainerName ? 2 : 1]
    const text = silent ? undefined : moved ? fillTrainerText(moved, '', name) : tr(`${name} se déplace au centre !`, `${name} shifted to the center!`)
    if (text) this.pushLog(text)
    this.view.events.push({ seq: ++this.eventSeq, fx: 'swap', side, slot: from, targetSlot: to, text })
  }

  private translate(parts: string[]): string | null {
    // deux dresseurs : « X envoie... » nomme le dresseur du monstre concerné
    const who = this.two && parts[2]?.startsWith('p2') ? this.two.labels[ownerOfUid(this.two.owners, parts[2].slice(parts[2].indexOf(':') + 2))] : this.trainerLabel || this.trainerName || undefined
    const ds = dsLine(parts, this.texts, { who: (tag) => this.labelOfTag(tag), item: (name) => this.dsItemName(name), lastMove: this.trail.lastMove, msg: msg() })
    if (ds !== undefined) return ds
    const recent = ultraLine(parts, (tag) => this.labelOfTag(tag))
    if (recent !== undefined) return recent
    return translateLine(parts, (tag) => this.labelOfTag(tag), who, this.texts?.sendsOut, msg(), this.texts, this.trail)
  }

  private trail = new AbilityTrail() // messages des talents qui dépendent des lignes d'avant (Intimidation, Torche...)

  private simMon(tag: string): SimMon | undefined {
    const uid = tag.slice(tag.indexOf(': ') + 2)
    return this.core.battle?.sides[tag.startsWith('p1') ? 0 : 1].pokemon.find((m) => m.name === uid)
  }

  // Suit les entrées et K.O. (expérience par adversaire vaincu) et complète les lignes de talents de contact.
  private track(parts: string[]): void {
    const kind = parts[1]
    const tag = parts[2] ?? ''
    const uid = tag.slice(tag.indexOf(': ') + 2)
    const hit = this.lastHit // cible de la ligne juste avant (le talent de contact réagit tout de suite après les dégâts)
    this.lastHit = ''
    if (kind === '-damage' && !parts.some((p) => p.startsWith('[from]'))) this.lastHit = tag
    else if (kind === 'switch' || kind === 'drag') this.ledger.switchIn(tag.slice(0, 3), uid)
    else if (kind === 'faint' && tag.startsWith('p1')) this.ledger.playerFainted(uid)
    else if (kind === 'faint') {
      const f = this.foes.find((x) => x.uid === uid)
      if (f) {
        const holders = this.noExpShare ? [] : this.party.filter((p) => p.heldItem === MULTI_EXP).map((p) => p.uid)
        const gains = this.ledger.foeFainted(uid, (regionGen() === 5 ? unysBaseExp : baseExp)(this.growth?.expYield[gameDex.species.get(f.species).num] ?? 64, f.level), holders, this.trainerName !== '', regionGen() === 4 ? this.party.filter((p) => LUCKY_EGG.includes(p.heldItem ?? '')).map((p) => p.uid) : [])
        // donnée tout de suite après le K.O., comme le jeu ; le combat attend la fin des messages (settleExp)
        if (gains.size > 0 && !this.noExp) this.expQueue = this.expQueue.then(() => this.grantExp(gains, f.level)).catch((e) => console.warn('[combat] expérience :', e))
      }
    } else if (kind === '-status' && parts[3] === 'slp' && !parts.some((p) => p.startsWith('[from]')) && hit && hit !== tag) {
      // Pose Spore (gen 3) : Showdown n'écrit pas la source du sommeil ; on la rajoute pour le message de la ROM
      if (this.simMon(hit)?.ability === 'effectspore') parts.push('[from] ability: Effect Spore', `[of] ${hit}`)
    } else if (kind === '-immune' && !parts.some((p) => p.startsWith('[from]'))) {
      // Lévitation (attaque Sol) et Benêt (Attraction) : Showdown n'écrit pas le talent ; on le rajoute pour le message de la ROM
      const ab = this.simMon(tag)?.ability
      const mv = gameDex.moves.get(this.trail.lastMove)
      if (ab === 'levitate' && mv.exists && mv.type === 'Ground') parts.push('[from] ability: Levitate')
      else if (ab === 'oblivious' && mv.id === 'attract') parts.push('[from] ability: Oblivious')
    }
  }

  private eventSeq = 0

  // Transforme une ligne de Showdown en événement visuel (voir BattleEvent).
  private pushEvent(parts: string[], text: string | null): void {
    const kind = parts[1]
    const tag = parts[2] ?? ''
    const side: 0 | 1 = tag.startsWith('p1') ? 0 : 1
    const slot: TriSlot = tag[2] === 'b' ? 1 : tag[2] === 'c' ? 2 : 0 // « p1b: ... » = place de droite en double
    let ev: Omit<BattleEvent, 'seq'> | null = null
    if (kind === 'switch' || kind === 'drag') {
      const uid = tag.slice(tag.indexOf(': ') + 2)
      if (this.view.triple && /^0(?!\d)/.test(parts[4] ?? '')) return // place vide ou monstre déjà K.O.
      const m = this.meta.get(uid)
      const lvl = /L(\d+)/.exec(parts[3] ?? '')
      const hp = /^(\d+)\/(\d+)(?: (\w+))?/.exec(parts[4] ?? '')
      const mon: BattleMon = {
        name: m?.label ?? uid,
        level: lvl ? Number(lvl[1]) : 100,
        hp: hp ? Number(hp[1]) : 1,
        maxHp: hp ? Number(hp[2]) : 1,
        status: hp?.[3] ? (hp[3] as StatusId) : undefined,
        dexNum: m?.dexNum,
        shiny: m?.shiny,
        gender: m?.gender,
        look: this.simMon(tag) ? this.formeLook(this.simMon(tag)!) : m?.look,
        ball: m?.ball,
        seals: m?.seals,
        expPct: side === 0 ? m?.expPct : undefined
      }
      ev = { fx: 'enter', side, text: text ?? undefined, mon }
      const prev = side === 0 ? ([this.view.player, this.view.player2, this.view.player3][slot] ?? null) : null
      if (prev && prev.hp > 0 && prev.name !== mon.name) ev.recallText = this.playerRecallText(prev)
      if (side === 1 && this.voluntarySwitch) {
        // changement voulu par le dresseur : « retire X » puis le nouveau monstre (recalled = celui qui revient)
        ev.recallText = this.voluntarySwitch.text
        this.pushLog(this.voluntarySwitch.text)
        if (this.voluntarySwitch.recalled) ev.recalled = this.voluntarySwitch.recalled
        this.voluntarySwitch = null
      }
    } else if (kind === 'move') {
      const mv = gameDex.moves.get(parts[3] ?? '')
      ev = { fx: 'move', side, text: text ?? undefined, failed: parts.slice(5).some((p) => p === '[miss]' || p === '[still]' || p === '[notarget]') || undefined, moveName: parts[3], moveType: mv.exists ? mv.type : undefined, moveNum: mv.exists ? mv.num : undefined }
      const tgt = parts[4] ?? ''
      if (this.view.doubles && /^p[12][abc]/.test(tgt)) {
        ev.targetSide = tgt.startsWith('p1') ? 0 : 1
        ev.targetSlot = tgt[2] === 'b' ? 1 : tgt[2] === 'c' ? 2 : 0
      }
    } else if (kind === '-prepare') {
      const last = this.view.events[this.view.events.length - 1]
      if (last?.fx === 'move') last.charge = true
    } else if (kind === '-damage' || kind === '-heal' || kind === '-sethp') {
      const m = /^(\d+)\/(\d+)/.exec(parts[3] ?? '')
      const frac = m ? Number(m[1]) / Math.max(1, Number(m[2])) : parts[3]?.startsWith('0') ? 0 : undefined
      if (frac !== undefined) ev = { fx: kind === '-damage' ? 'hit' : kind === '-heal' ? 'heal' : 'hp', side, frac, text: text ?? undefined }
    } else if (kind === '-mega' || kind === '-formechange' || kind === 'detailschange') {
      ev = this.formeEvent(kind, parts, tag, side, text)
    } else if (kind === 'faint') ev = { fx: 'faint', side, text: text ?? undefined }
    else if (kind === '-status') ev = { fx: 'status', side, status: parts[3] as StatusId, text: text ?? undefined }
    // guérison (réveil, dégel, Baie...) du monstre au combat : l'icône SOM/PAR... disparaît du cadre tout de suite
    else if (kind === '-curestatus' && /^p[12][ab]:/.test(tag)) ev = { fx: 'status', side, status: undefined, text: text ?? undefined }
    else if (kind === '-boost' || kind === '-unboost') {
      // animation de la ROM (B_ANIM_STATS_CHANGE) seulement si la stat a vraiment bougé
      const n = Number(parts[4] ?? 1)
      ev = { fx: 'stat', side, up: kind === '-boost', text: text ?? undefined, animArg: n > 0 ? statAnimArg(kind === '-boost', n, parts[3] ?? 'atk') : undefined }
    }
    else if (MOVE_FAIL_KINDS.has(kind) || (kind === '-activate' && /Protect|Detect|Endure|Spiky Shield|King's Shield|Baneful Bunker|Obstruct|Quick Guard|Wide Guard|Mat Block|Max Guard/i.test(parts[3] ?? ''))) {
      const last = this.view.events[this.view.events.length - 1]
      if (last?.fx === 'move') last.failed = true
    } else if ((kind === '-supereffective' || kind === '-resisted') && this.view.events.length > 0) {
      const last = this.view.events[this.view.events.length - 1]
      if (last.fx === 'hit') last.eff = kind === '-supereffective' ? 1 : -1
    } else if (kind === '-crit' && this.view.events.length > 0) {
      const last = this.view.events[this.view.events.length - 1]
      last.crit = true
    }
    if (!ev && text) ev = { fx: 'text', side, text }
    // animation de statut jouée par le jeu (statut infligé, confusion, endormi, dégâts de poison...)
    const sa = statusAnimFor(kind, parts)
    if (sa) {
      if (!ev) ev = { fx: 'text', side }
      ev.statusAnim = sa
    }
    // Platine rejoue la météo à chaque fin de tour
    const ds = dsFxFor(kind, isDsPlay() && kind === '-weather' ? parts.filter((p) => p !== '[upkeep]') : parts)
    if (ds) {
      if (!ev) ev = { fx: 'text', side }
      ev.dsFx = ds
      // Vampigraine : la graine va vers le lanceur ([of])
      const of = /^p([12])([ab])/.exec(parts.find((p) => p.startsWith('[of] '))?.slice(5) ?? '')
      if (ds === DS_FX.leechSeed && of) (ev.targetSide = of[1] === '1' ? 0 : 1), (ev.targetSlot = of[2] === 'b' ? 1 : 0)
    }
    // Morphing change l'image dans toutes les régions (l'entrée en jeu la rétablit) ; le reste est propre à Sinnoh
    if (isDsPlay() || kind === '-transform' || kind === 'switch' || kind === 'drag') ev = this.extras.apply(parts, ev, this.view.events, this.meta)
    if (isUnys()) ev = this.abilityPopup(parts, ev, side)
    if (!ev) return
    if ((kind === '-start' || kind === '-end') && parts[3] === 'Substitute') ev.sub = kind === '-start'
    if (slot && /^p[12][bc]/.test(tag)) ev.slot = slot
    this.view.events.push({ ...ev, seq: ++this.eventSeq })
    if (this.view.events.length > 80) this.view.events.shift()
  }

  // Méga-Évolution et changements de forme : la nouvelle forme part avec l'événement (image et modèle à changer).
  private formeEvent(kind: string, parts: string[], tag: string, side: 0 | 1, text: string | null): Omit<BattleEvent, 'seq'> | null {
    const mon = this.simMon(tag)
    const m = mon && this.meta.get(mon.name)
    const forme = mon && newForme(mon.species.id, m?.species)
    const shape = m && { dexNum: m.dexNum, shiny: m.shiny, gender: m.gender, look: { ...m.look, forme } }
    const trainers = this.two && side === 1 ? (uid: string): number => ownerOfUid(this.two!.owners, uid) : this.partner && side === 0 ? (uid: string): number => (this.partner!.mons.some((x) => x.uid === uid) ? 1 : 0) : null
    if (kind === '-mega') {
      if (!mon || !shape) return null
      if (trainers && this.core.battle) restoreOtherTrainer(this.core.battle, side, mon.name, trainers)
      return { fx: 'mega', side, text: text ?? undefined, mon: shape as unknown as BattleMon }
    }
    // la Méga a son propre événement ; les formes que le jeu dessine déjà (Morphéo...) gardent les leurs
    const shown = forme && !/-Mega/.test(parts[3] ?? '') && !this.extras.form(mon.name)
    return shown ? { fx: 'text', side, text: text ?? undefined, mon: shape as unknown as BattleMon } : text ? { fx: 'text', side, text } : null
  }

  /** Blanc 2 : la ligne fait agir un talent, à montrer dans sa fenêtre. */
  private abilityPopup(parts: string[], ev: Omit<BattleEvent, 'seq'> | null, side: 0 | 1): Omit<BattleEvent, 'seq'> | null {
    const tagged = (p: string): boolean => p.startsWith('[from] ability: ') || p.startsWith('ability: ')
    const name = parts[1] === '-ability' ? parts[3] : parts.find(tagged)?.replace(/^.*ability: /, '')
    const ability = gameDex.abilities.get(name ?? '')
    if (!name || !ability.exists) return ev
    const owner = parts.find((p) => p.startsWith('[of] '))?.slice(5) ?? parts[2] ?? ''
    const theirs = owner.startsWith('p2') ? 1 : owner.startsWith('p1') ? 0 : side
    const mon = this.meta.get(owner.slice(owner.indexOf(': ') + 2))?.label ?? owner.slice(owner.indexOf(': ') + 2)
    return { ...(ev ?? { fx: 'text' }), side: ev?.side ?? theirs, ability: { num: ability.num, mon, side: theirs } } as Omit<BattleEvent, 'seq'>
  }

  private async watchAll(): Promise<void> {
    for await (const chunk of this.streams.omniscient) {
      for (const line of chunk.split('\n')) if (line.startsWith('|')) this.handleLine(line)
      if (!this.finished) this.emit()
    }
  }

  private async watchPlayer(): Promise<void> {
    for await (const chunk of this.streams.p1) {
      let req = parseRequest(chunk)
      // choix refusé par Showdown (ex. changer pendant Ligotage) : on rouvre le menu, sauf s'il renvoie lui-même une demande
      if (!req && chunk.includes('|error|') && this.lastReq && !this.finished) {
        console.warn('[combat] choix du joueur refusé :', chunk.trim(), '· tour', this.view.turn) // trace dans le journal (combat figé)
        const todo = refusal(this.core.battle?.sides[0], chunk)
        if (todo === 'updated' && !this.autoSent) this.pushLog(msg().notNow)
        if (todo !== 'retry') continue
        // une attaque imposée refusée : on laisse le simulateur choisir, sinon on rouvre le menu
        if (this.autoSent) {
          this.autoSent = false
          void this.streams.p1.write('default')
          continue
        }
        this.pushLog(msg().notNow)
        req = this.lastReq
      }
      if (!req || req.wait || this.finished) continue
      await this.settleExp() // expérience du K.O. précédent d'abord (messages, niveau, attaque apprise)
      if (this.finished) continue
      this.lastReq = req
      this.autoSent = false
      this.view.party = (req.side?.pokemon ?? []).map((m) => parseMember(m, (u) => this.label(u), this.meta))
      if (this.view.triple) (req.side?.pokemon ?? []).forEach((m, i) => isEmptyPlace(m.ident.slice(m.ident.indexOf(':') + 2)) && (this.view.party[i].ally = true))
      if (isDsPlay()) this.sheets(req.side?.pokemon ?? [])
      // écran DS : un K.O. garde ses PV max (le simulateur ne les redit pas)
      if (isDsPlay()) for (const p of this.view.party) if (p.fainted) p.maxHp = this.core.battle?.sides[0].pokemon.find((m) => this.label(m.name) === p.name)?.maxhp ?? p.maxHp
      if (this.view.doubles) {
        this.doublesRequest(req)
        continue
      }
      if (this.view.rotation) this.reserveRequest(req)
      this.view.trapped = req.active?.[0]?.trapped === true
      const mustSwitch = !!req.forceSwitch?.[0]
      // attaque imposée (Danse-Fleur, Mania, Ultralaser qui recharge, Lance-Soleil chargé, Lutte...) : jouée sans menu
      const struggle = !mustSwitch && onlyStruggle(req.active?.[0]?.moves ?? [])
      if (!mustSwitch && !struggle && forcedMove(req.active?.[0]?.moves ?? []) && !this.view.reserve?.some(Boolean)) {
        this.autoSent = true
        this.view.mustSwitch = false
        this.send('move 1')
        continue
      }
      if (this.wally && !mustSwitch) {
        this.wallyAct()
        continue
      }
      if (this.palace && !mustSwitch && !struggle && this.palaceAct(req.active?.[0]?.moves ?? [], 0)) continue
      this.view.struggle = struggle || undefined
      this.view.moves = this.moveViews(mustSwitch || struggle ? [] : (req.active?.[0]?.moves ?? []))
      this.view.mustSwitch = mustSwitch
      this.view.waiting = false
      this.emit()
    }
  }

  // Rotatif : les attaques des deux monstres en retrait ; ils ne sont pas proposés au changement, sauf s'il n'y a plus qu'eux.
  private reserveRequest(req: Request): void {
    const battle = this.core.battle
    if (!battle) return
    const bench = (req.side?.pokemon ?? []).some((m, i) => i > 2 && !m.condition.endsWith('fnt'))
    this.view.reserve = RESERVES.map((k) => {
      const mon = battle.sides[0].pokemon[k]
      if (!mon || mon.fainted) return null
      const member = this.view.party[k]
      if (member && (!req.forceSwitch?.[0] || bench)) member.active = true
      if (req.forceSwitch?.[0]) return null
      refreshMoves(battle, mon)
      return { slot: k, name: this.label(mon.name), moves: this.moveViews(mon.getMoveRequestData().moves as RequestMove[]) }
    })
  }

  // Attaques proposées, avec leur efficacité contre l'adversaire (en double : seulement si elle est la même sur les deux).
  private moveViews(moves: RequestMove[]): BattleView['moves'] {
    const foes = (this.core.battle?.sides[1].active ?? []).filter((p) => p && !p.fainted && p.hp > 0)
    return moves.map((m) => {
      const dm = gameDex.moves.get(m.id ?? m.move)
      let mult: number | undefined
      if (foes.length > 0 && dm.category !== 'Status') {
        const mults = foes.map((f) => (gameDex.getImmunity(dm.type, f.getTypes()) ? 2 ** gameDex.getEffectiveness(dm.type, f.getTypes()) : 0))
        if (mults.every((x) => x === mults[0])) mult = mults[0]
      }
      return { id: dm.id, name: m.move, pp: m.pp ?? 0, maxPp: m.maxpp ?? 0, disabled: !!m.disabled, type: dm.type, mult, power: dm.basePower, accuracy: dm.accuracy === true ? 0 : dm.accuracy }
    })
  }

  // Double : on prépare la file des places qui doivent choisir (un K.O. sans remplaçant « passe »).
  private doublesRequest(req: Request): void {
    const team = req.side?.pokemon ?? []
    const force = req.forceSwitch
    let need: number[]
    const slots: number[] = this.view.triple ? TRIPLE_SLOTS : [0, 1]
    const ally = this.partner && this.core.battle ? this.core.battle.sides : null
    if (force) {
      const bench = team.filter((m) => !m.active && !m.condition.endsWith('fnt')).length
      need = slots.filter((s) => force[s]).slice(0, bench)
    } else need = slots.filter((s) => req.active?.[s] && team[s] && !team[s].condition.endsWith('fnt'))
    if (ally && this.partner) {
      // le partenaire choisit seul (place 2) : commande posée d'avance, le joueur ne décide que de sa place
      const mine = new Set(this.partner.mons.map((m) => m.uid))
      need = need.filter((s) => s !== 1)
      this.queue.reset(need)
      const cmd = foeDoublesCommand(req, ally[0], ally[1], (foe, target, moves) => partnerPick(foe, target, moves, this.rng), this.rng, undefined, (uid) => (mine.has(uid) ? 1 : 0))
      this.queue.preset(1, cmd.split(', ')[1] ?? 'pass')
    } else if (this.palace && !force && this.core.battle) {
      // Palais en double : les deux monstres choisissent seuls leur attaque et leur cible (battlePalaceDoubles.ts)
      const sd = this.core.battle.sides
      const p = palaceDoublesCommand(req.active, sd[0], sd[1], this.palace, this.palaceFlags, (m) => moveUsable(m as RequestMove), this.rng, 1)
      const parts = p.cmd.split(', ')
      this.queue.reset([])
      this.queue.preset(0, parts[0] ?? 'pass')
      this.queue.preset(1, parts[1] ?? 'pass')
    } else this.queue.reset(need)
    this.pendingMove = null
    this.view.targetPrompt = undefined
    this.view.mustSwitch = !!force
    this.view.waiting = false
    this.nextChoice()
  }

  private nextChoice(): void {
    const slot = this.queue.current()
    if (slot === null) {
      this.view.choosing = undefined
      // le partenaire fait la sienne quand le joueur ne la demande pas à ce tour (le simulateur en refuse deux)
      const command = this.queue.command()
      this.send(this.partner ? withMega(command, this.core.battle?.sides[0], (slot) => slot === 1) : command)
      return
    }
    this.curSlot = slot as TriSlot
    const req = this.lastReq
    const struggle = !this.view.mustSwitch && onlyStruggle(req?.active?.[slot]?.moves ?? [])
    if (!this.view.mustSwitch && !struggle && forcedMove(req?.active?.[slot]?.moves ?? [])) {
      // attaque imposée en double : même commande que Showdown attend, sans menu (cible gardée par le simulateur)
      this.queue.push('move 1')
      return this.nextChoice()
    }
    this.view.choosing = slot as TriSlot
    this.view.canShift = this.view.triple === true && slot !== 1 && !this.view.mustSwitch
    this.view.trapped = req?.active?.[slot]?.trapped === true
    this.view.struggle = struggle || undefined
    this.view.moves = this.moveViews(this.view.mustSwitch || struggle ? [] : (req?.active?.[slot]?.moves ?? []))
    this.emit()
  }

  // Choix d'une action : envoyé tout de suite en simple ; en double, envoyé quand les deux places ont choisi.
  private commit(cmd: string): void {
    if (this.wantMega && cmd.startsWith('move ')) cmd += ' mega'
    this.wantMega = false
    if (!this.view.doubles) return this.send(cmd)
    this.pendingMove = null
    this.view.targetPrompt = undefined
    this.queue.push(cmd)
    this.nextChoice()
  }

  // IA des dresseurs en Difficile / Hardcore (null = IA de la ROM, Normal et sauvages)
  private smartAi(): 'smart' | 'perfect' | null {
    const ai = this.difficulty?.trainerAi
    return this.trainerName && (ai === 'smart' || ai === 'perfect') ? ai : null
  }

  private allowFoeSwitch(): boolean {
    if (this.smartAi()) return true
    return this.aiSetup ? this.aiSetup.flags !== 0 : this.aiSkill > 0
  }

  private foeContext(turn: number): ReturnType<typeof buildFoeContext> {
    const sides = this.core.battle?.sides
    if (!sides) return null
    const d = this.difficulty
    const threat = this.smartAi() ? switchThreat(sides[1], sides[0]) : {}
    return buildFoeContext(sides[1], sides[0], {
      ...threat,
      items: this.foeItems,
      ...(isDsPlay() ? { boosts: X_ITEMS, firstTurn: (sides[1].active[0]?.activeTurns ?? 9) <= 1 } : {}),
      turn,
      lastSwitchTurn: this.lastFoeSwitchTurn,
      switchesDone: this.foeSwitches,
      allowSwitch: this.allowFoeSwitch(),
      tuning: { switchChance: d?.switchChance ?? 0.3, switchGap: d?.switchGap ?? 3, healBelow: d?.healBelow ?? 0.25, optimal: !!d?.optimalAi, smart: !!this.smartAi() }
    })
  }

  // Le dresseur change de monstre ou utilise un objet à la place d'attaquer. Vrai si une commande a été envoyée.
  private foeTurnAction(trapped: boolean): boolean {
    if (this.palace || this.arena) return false // Palais, Arène : le monstre ne change jamais de lui-même
    if (this.foeItems.length === 0 && !this.allowFoeSwitch()) return false
    const ctx = this.foeContext(this.view.turn)
    const foe = this.core.battle?.sides[1].active[0]
    if (!ctx || !foe) return false
    if (trapped) ctx.allowSwitch = false
    const act = decideFoeAction(ctx, this.rng)
    if (!act) return false
    const who = this.trainerLabel || this.trainerName
    const label = this.label(foe.name)
    if (act.kind === 'switch') {
      this.lastFoeSwitchTurn = this.view.turn
      this.foeSwitches++
      const retires = this.texts?.retires
      this.voluntarySwitch = { recalled: this.activeMon(1), text: retires ? fillText(retires, { trainer: who, mon: label }) : msg().withdraws(who, label) }
      void this.streams.p2.write(`switch ${act.slot}`)
      return true
    }
    const boost = isDsPlay() ? X_ITEMS[act.id] : undefined
    const item = boost ? { heal: 0, cures: [] as string[] } : FOE_ITEMS[act.id]
    const name = this.itemNames[act.id] || msg().anItem
    this.foeItems.splice(act.slot, 1) // consommé
    this.beforeFoeAction = () => {
      this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 1, text: msg().uses(who, name) })
      this.pushLog(msg().uses(who, name))
      const sim = this.core.battle
      if (boost === 'mist') foe.side.addSideCondition('mist', foe)
      else if (boost === 'focusenergy') foe.addVolatile('focusenergy')
      else if (boost && sim) sim.boost({ [boost]: 1 }, foe, foe)
      if (item.heal > 0) {
        foe.hp = Math.min(foe.maxhp, foe.hp + item.heal)
        const at = this.core.battle?.sides[1].active.indexOf(foe) ?? 0
        this.view.events.push({ seq: ++this.eventSeq, fx: 'heal', side: 1, slot: at > 0 ? (at as TriSlot) : 0, frac: foe.hp / Math.max(1, foe.maxhp) })
      }
      if (itemCures(item, foe.status ? String(foe.status) : null)) {
        foe.clearStatus()
        const t = msg().foeCured(label)
        // statut retiré du cadre aussi (sinon l'icône SOM restait et le monstre semblait attaquer en dormant)
        const at = this.core.battle?.sides[1].active.indexOf(foe) ?? 0
        this.view.events.push({ seq: ++this.eventSeq, fx: 'status', side: 1, slot: at === 1 ? 1 : 0, status: undefined, text: t })
        this.pushLog(t)
      }
    }
    // utiliser un objet prend le tour : le monstre « se repose » (message caché) pendant que le joueur agit
    this.suppressRecharge = true
    foe.addVolatile('mustrecharge')
    void this.streams.p2.write('move 1')
    return true
  }

  private async playFoe(): Promise<void> {
    for await (const chunk of this.streams.p2) {
      const req = parseRequest(chunk)
      // choix de l'ennemi refusé par Showdown : s'il attend encore un choix sans renvoyer de demande, on le laisse choisir
      if (!req && chunk.includes('|error|') && !this.finished) {
        console.warn('[combat] choix adverse refusé :', chunk.trim(), '· tour', this.view.turn)
        this.voluntarySwitch = null // changement refusé : pas de « retire X » au prochain monstre
        if (refusal(this.core.battle?.sides[1], chunk) === 'retry') void this.streams.p2.write('default')
        continue
      }
      if (!req || req.wait) continue
      await this.settleExp() // le dresseur envoie le suivant après les messages d'expérience
      if (this.finished) continue
      const sides = this.core.battle?.sides
      if (this.view.rotation && !req.forceSwitch) {
        // rotatif : l'adversaire choisit en même temps que le joueur (rotationTurn)
        this.foeHeld = req
        if (this.heldCommand !== null) this.rotationTurn(this.heldCommand)
        continue
      }
      if (this.view.triple && this.core.battle) {
        this.foeWrite(tripleFoeCommand(req, this.core.battle, (foe, target, moves) => this.pickFoeMove(foe, target, moves), this.rng))
        continue
      }
      if (this.view.doubles && sides && this.palace && !req.forceSwitch) {
        // Palais en double : chaque monstre choisit seul selon sa nature (battlePalaceDoubles.ts)
        const p = palaceDoublesCommand(req.active, sides[1], sides[0], this.palace, this.palaceFlags, (m) => moveUsable(m as RequestMove), this.rng, 1)
        if (p.unable.length > 0) this.suppressRecharge = true
        this.foeWrite(p.cmd)
        continue
      }
      if (this.view.doubles && sides) {
        // double : chaque monstre du dresseur choisit sa cible et son attaque (pas d'objet ni de changement volontaire)
        const smart = this.smartAi()
        // Difficile / Hardcore : cible = celle où sa meilleure attaque est la mieux notée
        const target = smart ? (foe: SimMon, moves: RequestMove[], opts: SimMon[]): SimMon | null => this.bestSmartTarget(foe, moves, opts, smart === 'perfect') : undefined
        const two = this.two
        this.foeWrite(foeDoublesCommand(req, sides[1], sides[0], (foe, target, moves) => this.pickFoeMove(foe, target, moves), this.rng, target, two ? (uid) => ownerOfUid(two.owners, uid) : undefined))
        continue
      }
      if (req.forceSwitch?.[0]) {
        const team = req.side?.pokemon ?? []
        const free = (m: RequestMon): boolean => !m.active && !m.condition.endsWith('fnt')
        let next = team.findIndex((m, i) => free(m) && (!this.view.rotation || i > 2)) // rotatif : la réserve avant les voisins
        if (next < 0) next = team.findIndex(free)
        if (next < 0) continue
        const ctx = this.trainerName && this.allowFoeSwitch() ? this.foeContext(this.view.turn) : null
        const better = ctx ? bestReplacement(ctx) : null // le dresseur envoie le monstre le plus efficace
        if (better) next = better.mon.slot - 1
        const send = (): void => this.foeWrite(`switch ${next + 1}`)
        const mine = this.core.battle?.sides[0]
        const canChange = !!mine && (mine.active[0]?.hp ?? 0) > 0 && mine.pokemon.some((p) => !p.isActive && !p.fainted)
        if (this.trainerName && canChange && !this.setMode) {
          const uid = team[next].ident.slice(team[next].ident.indexOf(': ') + 2)
          this.pendingFoe = send
          this.view.askSwitch = { trainer: this.trainerName, next: this.label(uid), picking: false }
          this.view.waiting = false // sinon le menu OUI/NON reste caché et le combat se fige
          this.emit()
        } else send()
        continue
      }
      const moves = req.active?.[0]?.moves ?? []
      // attaque imposée (Danse-Fleur, Ultralaser à recharger, Lutte...) : pas d'objet ni de changement, on la joue
      if (forcedMove(moves)) {
        this.foeWrite('move 1')
        continue
      }
      const runner = this.roamer && sides?.[1].active[0]
      const run = runner ? this.roamer!.foeTurn(runner) : 'act'
      if (runner && run === 'flee') {
        this.roamerFled(runner.name)
        continue
      }
      if (runner && run === 'wait') {
        runner.addVolatile('mustrecharge') // il ne fait rien ce tour
        this.suppressRecharge = true
        this.foeWrite('move 1')
        continue
      }
      if (this.trainerName && this.foeTurnAction(req.active?.[0]?.trapped === true)) continue
      const foe = sides?.[1].active[0]
      const me = sides?.[0].active[0]
      if (this.firstBattle && foe && me && me.hp * 100 <= me.maxhp * 20) {
        // AI_FirstBattle : if_hp_less_than / if_hp_equal AI_TARGET 20 -> flee
        this.pushLog(msg().wildFled(this.label(foe.name)))
        this.end('flee')
        continue
      }
      if (this.palace && this.palaceAct(moves, 1)) continue
      const pick = foe && me ? this.pickFoeMove(foe, me, moves) : validPick(moves, 0)
      this.foeWrite(pick < 0 ? 'default' : `move ${pick + 1}`)
    }
  }

  // Rotatif : les deux côtés tournent avant que quiconque attaque, puis les choix partent au simulateur.
  private rotationTurn(command: string): void {
    const battle = this.core.battle
    const req = this.foeHeld
    if (!battle || !req) {
      this.heldCommand = command
      return
    }
    this.foeHeld = null
    this.heldCommand = null
    const forced = forcedMove(req.active?.[0]?.moves ?? [])
    const theirs = foeRotation(battle, this.rng)
    if (this.rotateTo) rotate(battle, 0, this.rotateTo)
    this.rotateTo = 0
    if (theirs && rotate(battle, 1, theirs)) {
      const foe = battle.sides[1].active[0] as SimMon
      const moves = foe.getMoveRequestData().moves as RequestMove[]
      const pick = this.pickFoeMove(foe, battle.sides[0].active[0] as SimMon, moves)
      this.foeWrite(pick < 0 ? 'default' : `move ${pick + 1}`)
    } else if (forced) this.foeWrite('move 1')
    else if (!this.foeTurnAction(req.active?.[0]?.trapped === true)) {
      const moves = req.active?.[0]?.moves ?? []
      const foe = battle.sides[1].active[0] as SimMon
      const pick = this.pickFoeMove(foe, battle.sides[0].active[0] as SimMon, moves)
      this.foeWrite(pick < 0 ? 'default' : `move ${pick + 1}`)
    }
    void this.streams.p1.write(command)
  }

  // Palais : le monstre en jeu du camp `side` choisit seul son attaque selon sa nature (une fois sur deux hors de son groupe, il n'y arrive pas).
  private palaceAct(moves: RequestMove[], side: 0 | 1): boolean {
    const sides = this.core.battle?.sides
    const mon = sides?.[side].active[0]
    const other = sides?.[1 - side].active[0]
    if (!this.palace || !mon || !other) return false
    const low = this.palaceFlags.isLow(mon, sides?.flatMap((s) => s.active) ?? [])
    const c = palaceMove(this.palace, mon, other, moves, moves.map(moveUsable), low, this.rng, 1)
    if (!c) return false
    const write = (cmd: string): void => (side === 0 ? this.send(cmd) : void this.streams.p2.write(cmd))
    if (c.unable) {
      if (side === 1) this.suppressRecharge = true
      mon.addVolatile('mustrecharge')
      write('move 1')
    } else write(`move ${c.index + 1}`)
    return true
  }

  // Attaque de `foe` contre `me` : IA d'origine (scripts de la ROM), sinon IA de secours.
  private pickFoeMove(foe: SimMon, me: SimMon, moves: RequestMove[]): number {
    const sides = this.core.battle?.sides
    const mine = me.getTypes()
    const own = foe.getTypes()
    const aiMoves: AiMove[] = moves.map((m) => {
      const dm = gameDex.moves.get(m.id ?? m.move)
      const bp = dm.category === 'Status' ? 0 : dm.basePower || 40
      return { bp, type: dm.type, accuracy: dm.accuracy === true ? 100 : dm.accuracy, usable: moveUsable(m) }
    })
    if (forcedMove(moves)) return 0
    const effect = (t: string): number => (gameDex.getImmunity(t, mine) ? 2 ** gameDex.getEffectiveness(t, mine) : 0)
    let pick = -1
    const smart = this.smartAi()
    if (smart) {
      try {
        pick = smartChoice(foe, me, moves.map((m) => m.id ?? m.move), moves.map(moveUsable), smart === 'perfect', this.rng).index
      } catch {
        pick = -1 // état inattendu : IA de la ROM
      }
    }
    const aiSetup = this.two && this.two.owners.get(foe.name) === 1 && this.two.aiB ? this.two.aiB : this.aiSetup // 2 dresseurs : l'IA de chacun
    if (pick < 0 && aiSetup && sides) {
      try {
        pick = aiSetup.data.sinnoh
          ? sinnohChoice(aiSetup.flags, foe, me, moves.map((m) => m.id ?? m.move), moves.map(moveUsable), this.rng)
          : chooseAiMove(aiSetup, foe, sides[1], me, sides[0], moves.map(moveUsable), this.view.turn)
      } catch {
        pick = -1 // état inattendu : on retombe sur l'IA de secours
      }
    }
    if (pick < 0 || !moveUsable(moves[pick])) pick = pickFoeMove(aiMoves, own, effect, this.aiSkill, Math.random)
    // jamais une attaque entravée / sans PP (Showdown refuserait le choix et le combat se figerait)
    return validPick(moves, pick)
  }

  private bestSmartTarget(foe: SimMon, moves: RequestMove[], opts: SimMon[], perfect: boolean): SimMon | null {
    let best: { mon: SimMon; score: number } | null = null
    for (const t of opts) {
      const { score } = smartChoice(foe, t, moves.map((m) => m.id ?? m.move), moves.map(moveUsable), perfect, this.rng)
      if (!best || score > best.score) best = { mon: t, score }
    }
    return best?.mon ?? null
  }

  seals?: Record<string, NonNullable<BattleMon['seals']>> // Sinnoh : capsule de chaque monstre du joueur

  async start(party: StoredMon[], foeOrTeam: StoredMon | StoredMon[], growth: GrowthData | null = null): Promise<void> {
    const foes = Array.isArray(foeOrTeam) ? foeOrTeam : [foeOrTeam]
    // double seulement si chaque côté a 2 monstres en état de se battre (sinon combat simple, comme avant)
    this.view.doubles = this.doubles && (this.trainerName !== '' || this.wildPair) && foes.length >= 2 && party.filter((p) => p.currentHp > 0).length >= 2
    const triple = this.shape === 'triple' && foes.length >= 3
    const rotation = this.shape === 'rotation' && foes.length >= 3
    if (triple) {
      this.view.doubles = this.view.triple = true
      this.queue.size = 3
    }
    if (rotation) {
      this.view.rotation = true
      this.view.doubles = false
    }
    const partner = this.partner && foes.length >= 2 ? this.partner : null // dresseurs, ou 2 monstres sauvages
    if (partner) {
      this.view.doubles = true
      this.view.partner = true // dresseur partenaire : son image de dos entre avec celle du joueur
      this.view.partnerPic = partner.pic
    }
    else this.partner = null
    const ordered = triple ? triplePlayerTeam(party) : partner ? orderParty(party) : this.view.doubles || rotation ? orderPartyDoubles(party) : orderParty(party)
    // équipe du simulateur : monstre du joueur, monstre du partenaire, puis les réserves
    const side0 = partner ? [ordered[0], partner.mons[0], ...ordered.slice(1), ...partner.mons.slice(1)] : ordered
    const foe = foes[0]
    this.foes = foes
    this.view.wild = this.trainerName === ''
    if (partner && this.view.wild && !this.wildPair) this.noCatch = true // comme la ROM : pas de capture contre deux monstres
    for (const p of [...side0, ...foes]) {
      const sp = gameDex.species.get(p.species)
      const rate = growth?.growthRate[sp.num] ?? 0
      this.meta.set(p.uid, {
        label: p.nickname || sp.name,
        dexNum: sp.num,
        shiny: p.shiny,
        gender: p.gender === 'M' || p.gender === 'F' ? p.gender : undefined,
        look: monLook(sp.id, sp.num, p.uid, p.letter),
        species: sp.id,
        ball: p.ball,
        seals: (p as { seals?: BattleMon['seals'] }).seals ?? this.seals?.[p.uid], // adversaire : la sienne ; joueur : sa capsule
        expPct: expProgress(rate, p.level, p.exp),
        rate,
        ...(partner?.mons.includes(p) ? { ally: true } : {})
      })
    }
    this.party = ordered
    this.ledger = new ExpLedger(ordered.filter((p) => p.currentHp <= 0).map((p) => p.uid))
    this.foe = foe
    this.growth = growth
    if (this.trainerName) {
      const ball = (p: StoredMon): { hp: number; status?: string } => ({ hp: p.currentHp, status: p.status })
      this.view.tray = { player: trayOf(ordered.filter((p) => !isEmptyPlace(p.uid)).map(ball)), foe: trayOf(foes.map(ball)) }
    }
    if (this.trainerName && this.texts) {
      // « {Dresseur} veut se battre ! » (texte de la ROM) avant l'entrée des monstres
      const text = this.two && this.view.doubles ? tr(`${this.two.labels[0]} et ${this.two.labels[1]} veulent se battre !`, `${this.two.labels[0]} and ${this.two.labels[1]} want to battle!`) : fillTrainerText(this.texts.wants, this.trainerLabel || this.trainerName)
      this.pushLog(text)
      this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 1, text })
      if (partner?.intro) {
        this.pushLog(partner.intro)
        this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 0, text: partner.intro })
      }
    }
    const obey = isUnys() ? await unysObey(side0, (uid) => this.label(uid), this.rng) : null // Unys : monstre reçu trop fort (lu avant le départ : rien ne doit attendre ensuite)
    void this.watchAll()
    void this.watchPlayer()
    void this.playFoe()
    const set = (p: StoredMon): ReturnType<typeof toSet> => toSet(adaptMon(this.noMega && isMegaKey(p.heldItem) ? { ...p, heldItem: undefined } : p))
    const t1 = Teams.pack(side0.map(set))
    const t2 = Teams.pack(foes.map(set))
    await this.streams.omniscient.write(
      `>start ${JSON.stringify({ formatid: triple ? TRIPLE_FORMAT : regionFormat(this.view.doubles === true) })}\n` +
        `>player p1 ${JSON.stringify({ name: PLAYER_NAME, team: t1 })}`
    )
    if (this.core.battle) restoreSide(this.core.battle, 0, side0)
    if (this.core.battle && isUnys()) unysTeamLeft(this.core.battle) // K.O. au départ : la défaite doit finir le combat
    if (this.core.battle) closeFailedEvents(this.core.battle)
    if (this.core.battle && rulesGen() === 4) ds4Fixes(this.core.battle)
    if (this.core.battle && partner) installTwoTrainers(this.core.battle, (uid) => (partner.mons.some((m) => m.uid === uid) ? 1 : 0), 0)
    if (this.core.battle && this.two && this.view.doubles) installTwoTrainers(this.core.battle, (uid) => ownerOfUid(this.two!.owners, uid))
    else this.two = null // simple (moins de 2 monstres en forme) : un seul dresseur
    // 1er combat d'Émeraude : jamais de coup critique (CriticalHit refusé pour ce combat seulement)
    if ((this.firstBattle || this.wally) && this.core.battle) this.core.battle.onEvent('CriticalHit', this.core.battle.format, () => false)
    if (this.core.battle) obey?.(this.core.battle)
    if (this.arena && this.core.battle) installArena(this.core.battle) // avant la 1re demande d'attaque (arrivée du 2e joueur)
    if (this.core.battle && rotation) installRotation(this.core.battle)
    await this.streams.omniscient.write(`>player p2 ${JSON.stringify({ name: FOE_NAME, team: t2 })}`)
    if (this.core.battle && rotation) {
      this.core.battle.add('-trio', 'p1')
      this.core.battle.add('-trio', 'p2')
      this.core.battle.sendUpdates()
    }
    if (this.roamer && this.core.battle) restoreSide(this.core.battle, 1, foes) // PV et statut laissés à la dernière rencontre
    if (this.core.battle) this.opening?.(this.core.battle, foes)
    this.startFieldWeather()
  }

  // Météo du terrain (pluie, tempête de sable, sécheresse) : posée pour tout le combat (durée 0 = permanente, comme
  // B_WEATHER_*_PERMANENT du jeu) avec le texte de la ROM, comme ABILITYEFFECT_SWITCH_IN_WEATHER au début du combat.
  private startFieldWeather(): void {
    // 4e génération : la neige et le blizzard donnent la grêle ; le brouillard n'existe pas dans le simulateur
    const ds = isUnys() ? unysBattleWeather(this.fieldWeather) : isDsPlay() ? dsBattleWeather(this.fieldWeather) : null
    const id = isDsPlay() ? (ds === 'fog' ? null : ds) : battleWeatherOf(this.fieldWeather)
    const battle = this.core.battle
    if (!id || !battle) return
    battle.field.weather = id as ID
    battle.field.weatherState = battle.initEffectState({ id, duration: 0 })
    const t = this.texts?.weatherStarts
    const line = t && { raindance: t.rain, sandstorm: t.sandstorm, sunnyday: t.sun, hail: t.hail ?? '' }[id]
    const text = line ? line.replace(/\s*\n\s*/g, ' ') : null
    if (!text) return
    this.pushLog(text)
    this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 1, text })
    this.emit()
  }

  // Victoire : chaque monstre reçoit l'expérience gagnée à chaque K.O. adverse, puis le combat se termine.
  private async victory(): Promise<void> {
    if (this.rewarding || this.finished) return
    this.rewarding = true
    await this.settleExp()
    if (this.trainerName && this.prizeMoney > 0) {
      const wins = this.texts?.wins
      this.pushLog(wins ? fillText(wins, { player: this.trainer || 'Red', money: this.prizeMoney }) : msg().wins(this.trainer, this.prizeMoney))
      this.emit()
    }
    this.end('win')
  }

  // Défaite : l'expérience gagnée sur les adversaires déjà vaincus reste acquise (3e génération), puis le combat se termine.
  private async defeat(): Promise<void> {
    if (this.rewarding || this.finished) return
    this.rewarding = true
    await this.settleExp()
    const t = this.texts?.lostNoMons
    this.pushLog(t ? fillText(t, { player: this.trainer || 'Red' }) : msg().lostNoMons)
    this.end('lose')
  }

  // Attend que l'expérience des K.O. déjà lus soit donnée (messages, niveaux, attaques) avant que le combat continue.
  // Le tour de boucle (setImmediate) laisse d'abord le journal du simulateur arriver jusqu'aux lignes « faint ».
  private async settleExp(): Promise<void> {
    let q: Promise<void>
    do {
      await new Promise<void>((done) => setImmediate(done))
      q = this.expQueue
      await q
    } while (q !== this.expQueue)
  }

  // Expérience d'UN K.O. adverse (battleReward.ts), donnée tout de suite comme le jeu : messages joués un par un,
  // niveau, PV et stats pris par le simulateur, attaque apprise utilisable dès le tour suivant. Un monstre K.O. la garde.
  private async grantExp(gains: Map<string, number>, foeLevel = 0): Promise<void> {
    const battle = this.core.battle
    if (!battle || this.finished) return
    for (const mon of battle.sides[0].pokemon) {
      const stored = this.work.get(mon.name) ?? this.party.find((p) => p.uid === mon.name)
      let gain = gains.get(mon.name) ?? 0
      if (!stored || gain <= 0) continue
      if (regionGen() === 5) gain = unysScaledExp(gain, stored.level, foeLevel, LUCKY_EGG.includes(stored.heldItem ?? '')) // selon l'écart de niveau
      const down = mon.fainted || mon.hp <= 0
      const p: StoredMon = { ...stored, moves: [...stored.moves], currentHp: down ? 0 : mon.hp, pp: mon.baseMoveSlots.map((s) => s.pp) }
      this.work.set(p.uid, p)
      const meta = this.meta.get(p.uid)
      const io: RewardIo = {
        say: (text, stats) => {
          levelUpSim(battle, mon, p.level)
          // tableau des stats (écran DS) ; un équipier hors du combat est aussi nommé
          const bench = battle.sides[0].active.includes(mon) ? undefined : { name: meta?.label ?? p.species, gender: meta?.gender, level: p.level, dexNum: meta?.dexNum, form: meta?.look?.form }
          this.expEvent(mon, text, stats && isDsPlay() ? { levelStats: { ...stats, bench } } : undefined)
        },
        show: (q, pct) => {
          if (meta) meta.expPct = pct
          levelUpSim(battle, mon, q.level)
          this.expEvent(mon)
        },
        ask: (q, move) => this.askLearn(q, move)
      }
      await giveExp(p, gain, meta?.rate ?? 0, io)
      levelUpSim(battle, mon, p.level)
      syncSimMoves(mon, p)
      p.currentHp = mon.fainted ? 0 : mon.hp // K.O. après avoir gagné son expérience : la montée de niveau ne le relève pas
    }
  }

  // Message d'expérience (ou seule mise à jour de la barre si `text` est absent) : le monstre affiché suit son niveau.
  private expEvent(mon: SimMon, text?: string, extra?: Partial<BattleEvent>): void {
    if (text) this.pushLog(text)
    const i = this.core.battle?.sides[0].active.indexOf(mon) ?? -1
    if (text || i >= 0) {
      const slot = Math.max(0, i) as TriSlot
      const shown = i >= 0 ? (this.activeMon(0, slot) ?? undefined) : undefined
      this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 0, ...(i > 0 ? { slot } : {}), ...(text ? { text } : {}), ...(shown ? { mon: shown } : {}), ...extra })
      if (this.view.events.length > 80) this.view.events.shift()
    }
    this.emit()
  }

  private learnBefore: { waiting: boolean; mustSwitch: boolean } | null = null

  private askLearn(p: StoredMon, move: string): Promise<number> {
    this.view.learnPrompt = {
      mon: this.meta.get(p.uid)?.label ?? p.species,
      move: gameDex.moves.get(move).name,
      known: p.moves.map((m) => gameDex.moves.get(m).name),
      ids: [...p.moves, move]
    }
    if (isUnys())
      this.view.learnPrompt.moves = [...p.moves, move].map((id) => {
        const m = gameDex.moves.get(id)
        return { id, name: m.name, type: m.type, power: m.basePower, pp: m.pp, num: m.num, category: ['Physical', 'Special', 'Status'].indexOf(m.category), accuracy: m.accuracy === true ? 0 : m.accuracy }
      })
    if (isDsPlay()) {
      // écran DS : les quatre attaques et la nouvelle, avec leurs PP
      const meta = this.meta.get(p.uid)
      const slots = [...p.moves, move].map((id, i) => ({ id, pp: Math.min((i < 4 ? p.pp?.[i] : undefined) ?? Infinity, gameDex.moves.get(id).pp), maxpp: gameDex.moves.get(id).pp }))
      const sheet = monSheet({ ident: '' }, { level: p.level } as PartyMember, gameDex.species.get(p.species).types, slots, undefined, () => '')
      this.view.learnPrompt.ds = { name: meta?.label ?? p.species, gender: meta?.gender, level: p.level, dexNum: meta?.dexNum ?? 0, form: meta?.look?.form, sheet }
    }
    // en plein combat : le menu s'ouvre pour la question, puis l'écran revient à son état d'avant
    this.learnBefore = { waiting: this.view.waiting, mustSwitch: this.view.mustSwitch }
    this.view.waiting = false
    this.view.mustSwitch = false
    this.emit()
    return new Promise((resolve) => {
      this.learnResolve = resolve
    })
  }

  private answerLearn(forget: number): void {
    const resolve = this.learnResolve
    if (!resolve || !Number.isInteger(forget)) return
    this.learnResolve = null
    this.view.learnPrompt = undefined
    if (this.learnBefore) Object.assign(this.view, this.learnBefore)
    this.learnBefore = null
    this.emit()
    resolve(forget)
  }

  private pendingFoe: (() => void) | null = null
  private lastReq: Request | null = null
  private autoSent = false // dernière commande du joueur = attaque imposée envoyée sans menu

  // Changement gratuit avant l'envoi du monstre suivant du dresseur (comme dans le jeu), puis il envoie le sien.
  private answerAskSwitch(action: BattleAction): void {
    const ask = this.view.askSwitch
    const send = this.pendingFoe
    if (!ask || !send) return
    const finish = (): void => {
      this.pendingFoe = null
      this.view.askSwitch = undefined
      this.view.waiting = true
      send()
    }
    if (action.type === 'askSwitch') {
      if (!action.yes) return finish()
      ask.picking = true
      this.emit()
    } else if (action.type === 'switch' && ask.picking) {
      const side = this.core.battle?.sides[0]
      const target = side?.pokemon[action.index]
      if (!side || !target || target.isActive || target.fainted) return
      this.pendingFoe = null
      this.view.askSwitch = undefined
      this.view.waiting = true
      this.core.battle?.actions.switchIn(target, 0)
      send()
    }
  }

  act(action: BattleAction): void {
    if (this.view.askSwitch) return this.answerAskSwitch(action)
    if (action.type === 'learn') return this.answerLearn(action.forget)
    if (this.finished || this.view.waiting) return
    if (action.type === 'target') return this.chooseTarget(action.index)
    if (this.pendingMove) return // une cible est attendue
    if (action.type === 'move') {
      this.wantMega = action.mega === true && this.view.canMega === true
      return this.chooseMove(action.index, action.rotate)
    }
    if (action.type === 'shift') return this.view.canShift ? this.commit('shift') : undefined
    if (action.type === 'switch') return this.chooseSwitch(action.index)
    if (action.type === 'run') return this.run()
    if (action.type === 'ball') return this.throwBall(action.ball)
    this.pushLog(msg().noItem)
    this.emit()
  }

  private roamerFled(name: string): void {
    this.pushLog(msg().wildFled(this.label(name)))
    this.end('flee')
  }

  // PV et statut de l'adversaire (gardés pour le monstre errant)
  foeState(): { hp: number; status?: string } | null {
    const m = this.core.battle?.sides[1].active[0]
    return m ? { hp: m.fainted ? 0 : m.hp, status: m.status || undefined } : null
  }

  private send(command: string): void {
    const battle = this.core.battle
    if (this.roamer && battle && !this.view.mustSwitch && this.roamer.beforePlayer(battle, command, this.rng)) return this.roamerFled(battle.sides[1].active[0]!.name)
    this.view.waiting = true
    this.view.moves = []
    this.emit()
    if (this.view.rotation && this.lastReq && !this.lastReq.forceSwitch) return this.rotationTurn(command)
    void this.streams.p1.write(command)
  }

  private chooseMove(index: number, turnTo?: 1 | 2): void {
    const back = turnTo ? this.view.reserve?.find((r) => r?.slot === turnTo) : undefined
    if (turnTo && (!back || this.view.mustSwitch)) return
    if (this.view.struggle && !this.view.mustSwitch && !back) {
      // « {MON} n'a plus de capacité ! » (texte de la ROM), puis Lutte
      const who = this.chooser()
      const name = who?.name ?? msg().yourMon
      const text = this.texts?.noMovesLeft ? fillText(this.texts.noMovesLeft, { mon: name }) : msg().noMovesLeft(name)
      this.pushLog(text)
      this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 0, text })
      this.view.struggle = undefined
      return this.commit('move 1')
    }
    const m = (back?.moves ?? this.view.moves)[index]
    if (m?.disabled && !this.view.mustSwitch) {
      // attaque sous Entrave : refusée avec un message, le menu reste ouvert
      this.pushLog(msg().disabled(m.name))
      this.emit()
      return
    }
    if (!m || m.disabled || this.view.mustSwitch) return
    this.rotateTo = back ? back.slot : 0
    if (!this.view.doubles) return this.commit(`move ${index + 1}`)
    // double : l'attaque vise un seul monstre -> on demande lequel s'il y a le choix
    const rm = this.lastReq?.active?.[this.curSlot]?.moves[index]
    const sides = this.core.battle?.sides
    // pas de « target » dans la demande (attaque en cours ou verrouillée) : le simulateur refuse toute cible
    const target = rm ? rm.target : gameDex.moves.get(m.name).target
    if (!sides || !target || !needsTarget(target)) return this.commit(`move ${index + 1}`)
    const triple = this.view.triple ? this.core.battle : null
    const self = sides[0].active[this.curSlot]
    const options = triple ? tripleOptions(triple, self, target, (p) => this.label(p.name)) : targetOptions(target, this.curSlot as Slot, sides[0], sides[1], (p) => this.label(p.name))
    if (options.length <= 1) return this.commit(`move ${index + 1} ${options[0]?.loc ?? (triple ? tripleDefaultLoc(triple, self, target) : defaultLoc(target, this.curSlot as Slot))}`)
    this.pendingMove = { index, options }
    this.view.targetPrompt = { move: m.name, ...(triple ? { three: true } : {}), options: options.map(({ label, side, slot }) => ({ label, side, slot })) }
    this.emit()
  }

  private chooser(): BattleMon | null | undefined {
    return this.view.doubles ? [this.view.player, this.view.player2, this.view.player3][this.curSlot] : this.view.player
  }

  private chooseTarget(index: number): void {
    const p = this.pendingMove
    if (!p) return
    if (index < 0) {
      // retour au choix de l'attaque
      this.pendingMove = null
      this.view.targetPrompt = undefined
      this.emit()
      return
    }
    const o = p.options[index]
    if (o) this.commit(`move ${p.index + 1} ${o.loc}`)
  }

  private chooseSwitch(index: number): void {
    const m = this.view.party[index]
    if (!m || m.ally || m.active || m.fainted || this.queue.switched.has(index)) return
    if ((this.view.trapped || this.arena) && !this.view.mustSwitch) {
      const who = this.chooser()
      this.pushLog(msg().cantRecall(who?.name ?? msg().yourMon))
      this.emit()
      return
    }
    if (this.view.doubles) this.queue.switched.add(index)
    this.commit(`switch ${index + 1}`)
  }

  // Lancer de balle : capture (battleCatch.ts) ou, en cas d'échec, l'adversaire joue son tour.
  private throwBall(ball: string): void {
    const battle = this.core.battle
    const mine = battle?.sides[0].active[0]
    const left = this.wildPair && this.view.doubles ? (battle?.sides[1].active ?? []).filter((m) => m && !m.fainted) : undefined
    const theirs = left ? left[0] : battle?.sides[1].active[0]
    if (!battle || !mine || !theirs || !this.foe || !this.view.wild || this.view.mustSwitch) return
    if (this.noCatch || (left && left.length > 1)) {
      this.pushLog(msg().cantCatch)
      this.emit()
      return
    }
    const meta = this.meta.get(theirs.name)
    const rate = this.catchRates?.[meta?.dexNum ?? 0] ?? 45
    const special = this.ballContext ? { ctx: this.ballContext, name: this.view.extraBalls?.find((b) => b.id === ball)?.name } : undefined
    const out = throwBall(battle, ball, rate, (left && this.foes.find((f) => f.uid === theirs.name)) || this.foe, meta?.label ?? this.foe.species, this.trainer, this.rng, special, this.texts?.ballThrow, theirs)
    out.lines.forEach((l) => this.pushLog(l))
    this.view.captureAnim = { id: ++this.animId, ball, text: this.texts?.ballThrow && out.lines[0], shakes: out.shakes, caught: !!out.captured, failText: out.captured ? undefined : out.lines[1] }
    if (out.captured) {
      this.end('caught', undefined, out.captured)
      return
    }
    if (left) {
      for (const m of battle.sides[0].active) if (m && !m.fainted) m.addVolatile('mustrecharge')
      return this.send('default')
    }
    mine.addVolatile('mustrecharge')
    this.send('move 1')
  }

  // Tour de Timmy : attaque 1, puis la capture guidée (délai d'un tour du contrôleur de la ROM, B_WAIT_TIME_LONG).
  private wallyAct(): void {
    if (!this.wally) return
    this.view.moves = []
    this.view.waiting = true
    const ask = this.texts?.wally?.ask
    // DS : le message du menu (qui se pilote tout seul) avant chaque attaque montrée
    if (ask && this.view.player && this.wallyTurns < this.wally.attackTurns) this.say(fillText(ask, { mon: this.view.player.name }))
    this.emit()
    const next = this.wallyTurns++ < this.wally.attackTurns ? (): void => this.send('move 1') : (): void => this.wallyCatch()
    setTimeout(() => {
      if (!this.finished) next()
    }, WALLY_WAIT_MS)
  }

  private wallyCatch(): void {
    const theirs = this.core.battle?.sides[1].active[0]
    const w = this.texts?.wally
    const ball = msg().ballNames.pokeball
    const foe = theirs ? this.label(theirs.name) : ''
    if (this.view.player) this.pushLog(this.playerRecallText(this.view.player))
    if (w) this.say(fillText(w.throwNow, {}))
    const used = w ? fillText(w.usedItem.replace(/\{ITEM\}/g, ball), {}) : msg().throwBall(ball)
    this.pushLog(used)
    this.pushLog(w ? fillText(w.caught, { mon: foe }) : msg().caught(foe))
    // le lancer attend que les attaques soient jouées à l'écran
    this.view.captureAnim = { id: ++this.animId, ball: 'pokeball', shakes: 3, caught: true, text: used, after: true }
    this.end('caught')
  }

  // Phrase dite à son tour parmi les événements joués à l'écran.
  private say(text: string): void {
    this.pushLog(text)
    this.view.events.push({ seq: ++this.eventSeq, fx: 'text', side: 0, text })
  }

  // Fuite (formule de la 3e génération) : réussite automatique si on est au moins aussi rapide.
  private run(): void {
    if (this.view.mustSwitch) return
    if (this.trainerName) {
      this.pushLog(msg().noFleeTrainer)
      this.emit()
      return
    }
    if (this.firstBattle) {
      this.pushLog(this.texts?.dontLeaveBirch || msg().noFleeTrainer)
      this.emit()
      return
    }
    const sides = this.core.battle?.sides
    const mine = sides?.[0].active[0]
    const theirs = sides?.[1].active[0]
    if (!mine || !theirs) return
    const a = mine.getStat('spe')
    const b = Math.max(1, theirs.getStat('spe'))
    let escaped = a >= b
    if (!escaped) {
      this.escapeAttempts++
      escaped = Math.floor((a * 128) / b) + this.escapeAttempts * 30 > Math.floor(Math.random() * 256)
    }
    if (escaped) {
      this.pushLog(msg().fled)
      this.end('flee')
      return
    }
    this.pushLog(msg().cantFlee)
    // La tentative ratée prend le tour : le monstre « se repose » pendant que l'adversaire attaque.
    mine.addVolatile('mustrecharge')
    this.send('move 1')
  }
}

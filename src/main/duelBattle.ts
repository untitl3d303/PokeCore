// Combat entre joueurs : un seul simulateur @pkmn/sim, chez celui qui a proposé (l'autorité).
// Deux côtés humains ; chaque joueur reçoit SA vue (BattleView) : pour l'invité, p1 et p2 sont inversés,
// si bien que l'écran de combat existant s'affiche tel quel (son monstre de dos, l'autre de face).
import { newForme } from './battleMega'
import { tr } from '@shared/lang/tr'
import { msg } from './gameLang'
import { BattleStreams, Dex, Teams, type Side as SimSide } from '@pkmn/sim'
import type { BattleAction, BattleEvent, BattleMon, BattleView, PartyMember, StatusId } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { formOf, UNOWN_NUM } from '@shared/unown'
import type { MonLook } from '@shared/monLook'
import { monToken, type DuelEndReason, type Side } from '@shared/coop/duel'
import { fillText, fillTrainerText, type BattleTexts } from '@shared/battleTexts'
import { DS_FX, dsFxFor, statAnimArg, statusAnimFor } from '@shared/battleAnims'
import { translateLine } from './battleText'
import { AbilityTrail } from './battleAbility'
import { orderParty, restoreSide, toSet } from './battleSetup'
import { applyFairyChart, battleFormat, gbaDex } from './gameData'
import type { SimMon } from './simTypes'
import { ChoiceQueue, defaultLoc, needsTarget, orderPartyDoubles, targetOptions, type Slot, type TargetOption } from './battleDoubles'

interface ReqMove {
  move: string
  id: string
  pp?: number
  maxpp?: number
  disabled?: boolean
  target?: string
}
interface ReqMon {
  ident: string
  details: string
  condition: string
  active: boolean
}
interface Req {
  active?: { moves: ReqMove[]; trapped?: boolean }[]
  forceSwitch?: boolean[]
  side?: { pokemon: ReqMon[] }
  wait?: boolean
}

interface Meta {
  label: string
  dexNum: number
  shiny: boolean
  gender?: 'M' | 'F'
  look?: MonLook
  species?: string // forme du départ (nom du simulateur)
}

const SIM_NAMES = ['P1', 'P2', 'P3', 'P4'] as const

export type PvpKind = 'single' | 'double' | 'multi' // multi = 2 contre 2 : p1 + p3 contre p2 + p4, chacun sa place

// Showdown n'a pas de « Multi Custom Game » : on le crée d'après le Doubles Custom Game de la même génération.
function ensureMultiFormat(formatid: string): void {
  const m = /^gen(\d)multicustomgame/.exec(formatid)
  if (!m) return
  const R = Dex.data.Rulesets as Record<string, object>
  const id = `gen${m[1]}multicustomgame`
  if (!R[id]) R[id] = { ...R[`gen${m[1]}doublescustomgame`], name: `[Gen ${m[1]}] Multi Custom Game`, gameType: 'multi' }
}

// Ligne vue par un joueur de l'équipe `team` : son équipe devient p1, l'autre p2 ; la place (a/b) est gardée.
export function teamView(parts: string[], team: number): string[] {
  return parts.map((p) => {
    const m = /^p([1-4])([ab]?)(:|$)/.exec(p)
    return m ? `p${((Number(m[1]) - 1) % 2 ^ team) + 1}${p.slice(2)}` : p
  })
}

function parseReq(chunk: string): Req | null {
  for (const line of chunk.split('\n')) {
    if (!line.startsWith('|request|')) continue
    try {
      return JSON.parse(line.slice('|request|'.length)) as Req
    } catch {
      return null
    }
  }
  return null
}

// Apparence au départ : lettre de Zarbi, ou forme de l'espèce (Alola, appareils de Motisma...)
function startLook(sp: { id: string; num: number; forme: string }, form: number | undefined): MonLook | undefined {
  if (form) return { form }
  return sp.forme && sp.num !== UNOWN_NUM ? { forme: sp.id } : undefined
}

// Inverse p1 <-> p2 dans une ligne du journal (vue de l'invité).
export function swapSides(parts: string[]): string[] {
  return parts.map((p) => (/^p[12][ab]?(:|$)/.test(p) ? (p[1] === '1' ? 'p2' : 'p1') + p.slice(2) : p))
}

function emptyView(): BattleView {
  return { turn: 0, player: null, foe: null, moves: [], party: [], mustSwitch: false, log: [], events: [], result: null, waiting: true, balls: {}, wild: false, items: [] }
}

export class PvpSession {
  private core = new BattleStreams.BattleStream()
  private streams = BattleStreams.getPlayerStreams(this.core)
  private meta = new Map<string, Meta>() // clé « côté|uid » : deux joueurs peuvent avoir le même uid
  private finished = false
  private dex: typeof gbaDex = gbaDex // attaques et types du format joué
  private readonly n: number // joueurs : 2, ou 4 en 2 contre 2
  private readonly doubles: boolean // 2 monstres par équipe (double ou 2 contre 2)
  private readonly multi: boolean
  // un élément par joueur (index = joueur : 0 = p1, 1 = p2, 2 = p3, 3 = p4 ; équipe = joueur % 2)
  private views: BattleView[]
  private lastReq: (Req | null)[]
  private autoSent: boolean[]
  private seq: number[]
  texts: (BattleTexts | null)[] // phrases de la ROM, par joueur (null = phrases par défaut : rien de la ROM vers l'invité)
  private trails: AbilityTrail[] // messages des talents (Intimidation...), un suivi par joueur
  // combat double : choix place par place, et attaque en attente de sa cible, pour chaque joueur
  private queues: ChoiceQueue[]
  seed?: number[] // graine du simulateur : deux écrans rejouent le même combat (Tour de Combat à deux)
  onSim?: (battle: NonNullable<BattleStreams.BattleStream['battle']>) => void // simulateur créé, avant les joueurs (Tour à deux : empreintes)
  // Lecture seule pour l'ordinateur qui joue une place (Tour à deux) : simulateur et demande en cours.
  get sim() {
    return this.core.battle
  }
  request(player: number) {
    return this.lastReq[player]
  }
  private pending: ({ index: number; options: TargetOption[] } | null)[]

  constructor(
    private names: string[], // noms affichés des joueurs (ordre du simulateur : p1, p2, p3, p4)
    private onUpdate: (player: number, view: BattleView) => void,
    private onEnd: (winner: Side | null, reason: DuelEndReason) => void, // winner = équipe gagnante (0 = p1/p3), null = match nul
    private format: string = battleFormat, // Arène : génération et clauses des règles (gen5customgame@@@...)
    kind: PvpKind = 'single' // le format doit aller avec (doubles / multi)
  ) {
    applyFairyChart() // la résistance de l'Acier au type Fée suit les générations cochées
    const modern = /^gen([67])/.exec(format)
    if (modern) this.dex = Dex.forGen(Number(modern[1])) as unknown as typeof gbaDex // règles de 6e ou 7e génération
    this.multi = kind === 'multi'
    this.doubles = kind !== 'single'
    this.n = this.multi ? 4 : 2
    const each = <T>(f: () => T): T[] => Array.from({ length: this.n }, f)
    this.views = each(emptyView)
    this.lastReq = each(() => null)
    this.autoSent = each(() => false)
    this.seq = each(() => 0)
    this.texts = each(() => null)
    this.trails = each(() => new AbilityTrail())
    this.queues = each(() => new ChoiceQueue())
    this.pending = each(() => null)
  }

  private teamOf(player: number): Side {
    return (player % 2) as Side
  }

  // Joueur qui tient la place `slot` de l'équipe `team`.
  private playerAt(team: number, slot: number): number {
    return this.multi ? team + 2 * slot : team
  }

  // Monstre du simulateur à la place `slot` de l'équipe `team`.
  private simActive(team: number, slot: number): SimMon | null {
    const sides = this.core.battle?.sides
    return (this.multi ? sides?.[team + 2 * slot]?.active[0] : sides?.[team]?.active[slot]) ?? null
  }

  // Noms des joueurs de l'autre équipe (« Bob » ou « Bob & Léa »).
  private foeNames(player: number): string {
    return this.names.filter((_, i) => this.teamOf(i) !== this.teamOf(player)).join(' & ')
  }

  get done(): boolean {
    return this.finished
  }

  async start(teams: StoredMon[][]): Promise<void> {
    const ordered = teams.slice(0, this.n).map((t) => (this.doubles && !this.multi ? orderPartyDoubles(t) : orderParty(t)))
    if (this.doubles) for (const v of this.views) v.doubles = true
    ordered.forEach((team, side) => {
      for (const p of team) {
        const sp = gbaDex.species.get(p.species)
        // nom d'espèce en jeton : chaque joueur le traduit avec sa ROM (untoken)
        this.meta.set(`${side}|${p.uid}`, { species: sp.id, label: p.nickname || monToken(sp.num), dexNum: sp.num, look: startLook(sp, formOf(sp.num, p)), shiny: p.shiny, gender: p.gender === 'M' || p.gender === 'F' ? p.gender : undefined })
      }
    })
    for (let v = 0; v < this.n; v++) {
      const tx = this.texts[v]
      const foes = this.foeNames(v)
      const t = tx?.wants ? fillTrainerText(tx.wants, foes) : `${foes} veut se battre !`
      this.pushLog(v, t)
      this.views[v].events.push({ seq: ++this.seq[v], fx: 'text', side: 1, text: t })
    }
    void this.watchAll()
    for (let v = 0; v < this.n; v++) void this.watchPlayer(v)
    ensureMultiFormat(this.format)
    await this.streams.omniscient.write(`>start ${JSON.stringify({ formatid: this.format, ...(this.seed ? { seed: this.seed } : {}) })}`)
    if (this.core.battle) this.onSim?.(this.core.battle)
    for (let p = 0; p < this.n; p++) {
      await this.streams.omniscient.write(`>player p${p + 1} ${JSON.stringify({ name: SIM_NAMES[p], team: Teams.pack(ordered[p].map(toSet)) })}`)
      if (this.core.battle) restoreSide(this.core.battle, p, ordered[p], this.dex)
    }
  }

  getView(player: number): BattleView {
    return this.views[player]
  }

  // Choix d'un joueur (attaque, changement, abandon). Ignoré s'il n'a pas la main.
  act(side: number, action: BattleAction): void {
    if (this.finished) return
    if (action.type === 'run') return this.forfeit(side, 'forfeit')
    const v = this.views[side]
    if (v.waiting) return
    if (this.doubles) return this.actDoubles(side, action)
    if (action.type === 'move') {
      const m = v.moves[action.index]
      if (v.mustSwitch || !m) return
      if (m.disabled) {
        this.pushLog(side, msg().disabled(m.name))
        return this.emit(side)
      }
      this.wantMega[side] = action.mega === true && v.canMega === true
      return this.send(side, this.mega(side, `move ${action.index + 1}`))
    }
    if (action.type === 'switch') {
      const m = v.party[action.index]
      if (!m || m.active || m.fainted) return
      if (v.trapped && !v.mustSwitch) {
        this.pushLog(side, msg().cantRecall(v.player?.name ?? msg().yourMon))
        return this.emit(side)
      }
      return this.send(side, `switch ${action.index + 1}`)
    }
  }

  // Double : chaque place choisit à son tour (attaque + cible, ou changement) ; la commande part quand toutes ont choisi.
  private actDoubles(side: number, action: BattleAction): void {
    const v = this.views[side]
    const q = this.queues[side]
    const slot = q.current()
    if (slot === null) return
    const pend = this.pending[side]
    if (action.type === 'target') {
      if (!pend) return
      if (action.index < 0) {
        // retour au choix de l'attaque
        this.pending[side] = null
        v.targetPrompt = undefined
        return this.emit(side)
      }
      const o = pend.options[action.index]
      if (o) this.commit(side, `move ${pend.index + 1} ${o.loc}`)
      return
    }
    if (pend) return
    const who = slot === 1 ? v.player2 : v.player
    if (action.type === 'move') {
      const m = v.moves[action.index]
      if (v.mustSwitch || !m) return
      if (m.disabled) {
        this.pushLog(side, msg().disabled(m.name))
        return this.emit(side)
      }
      this.wantMega[side] = action.mega === true && v.canMega === true
      const rm = this.lastReq[side]?.active?.[this.multi ? 0 : slot]?.moves[action.index]
      const target = rm ? rm.target : this.dex.moves.get(m.name).target // sans « target » : aucune cible acceptée
      if (!this.core.battle || !target || !needsTarget(target)) return this.commit(side, `move ${action.index + 1}`)
      const label = (p: { name: string; side: { n: number } }): string => this.meta.get(`${p.side.n}|${p.name}`)?.label ?? p.name
      // côtés vus comme en double : 2 places par équipe (en 2 contre 2, une place = un joueur)
      const team = (t: number): SimSide => ({ active: [this.simActive(t, 0), this.simActive(t, 1)] }) as unknown as SimSide
      const mine = this.teamOf(side)
      const options = targetOptions(target, slot, team(mine), team(1 - mine), label)
      if (options.length <= 1) return this.commit(side, `move ${action.index + 1} ${options[0]?.loc ?? defaultLoc(target, slot)}`)
      this.pending[side] = { index: action.index, options }
      v.targetPrompt = { move: m.name, options: options.map(({ label: l, side: s, slot: p }) => ({ label: l, side: s, slot: p })) }
      return this.emit(side)
    }
    if (action.type === 'switch') {
      const m = v.party[action.index]
      if (!m || m.active || m.fainted || q.switched.has(action.index)) return
      if (v.trapped && !v.mustSwitch) {
        this.pushLog(side, msg().cantRecall(who?.name ?? msg().yourMon))
        return this.emit(side)
      }
      q.switched.add(action.index)
      this.commit(side, `switch ${action.index + 1}`)
    }
  }

  private wantMega: boolean[] = []
  noMega = false // Arène

  /** « mega » demandé avec l'attaque : ajouté à la commande de cette place (le simulateur refuse s'il ne le peut pas) */
  private mega(side: number, cmd: string): string {
    const want = this.wantMega[side] && cmd.startsWith('move ')
    this.wantMega[side] = false
    return want ? `${cmd} mega` : cmd
  }

  private commit(side: number, cmd: string): void {
    cmd = this.mega(side, cmd)
    this.pending[side] = null
    this.views[side].targetPrompt = undefined
    this.queues[side].push(cmd)
    this.nextChoice(side)
  }

  // Double : places qui doivent choisir (un K.O. sans remplaçant « passe »).
  private doublesRequest(side: number, req: Req): void {
    const view = this.views[side]
    const team = req.side?.pokemon ?? []
    const force = req.forceSwitch
    let need: Slot[]
    if (this.multi) {
      // 2 contre 2 : ma seule place (p1/p2 à gauche, p3/p4 à droite)
      const mySlot: Slot = side >= 2 ? 1 : 0
      const bench = team.filter((m) => !m.active && !m.condition.endsWith('fnt')).length
      const ok = force ? !!force[0] && bench > 0 : !!req.active?.[0] && !!team[0] && !team[0].condition.endsWith('fnt')
      need = ok ? [mySlot] : []
    } else if (force) {
      const bench = team.filter((m) => !m.active && !m.condition.endsWith('fnt')).length
      need = ([0, 1] as const).filter((s) => force[s]).slice(0, bench)
    } else need = ([0, 1] as const).filter((s) => req.active?.[s] && team[s] && !team[s].condition.endsWith('fnt'))
    this.queues[side].reset(need)
    this.pending[side] = null
    view.targetPrompt = undefined
    view.mustSwitch = !!force
    view.waiting = false
    this.nextChoice(side)
  }

  private nextChoice(side: number): void {
    const view = this.views[side]
    const q = this.queues[side]
    const slot = q.current()
    if (slot === null) {
      view.choosing = undefined
      return this.send(side, this.multi ? q.commandFor(side >= 2 ? 1 : 0) : q.command())
    }
    const req = this.lastReq[side]
    const ri = this.multi ? 0 : slot // en 2 contre 2, la demande du simulateur n'a que ma place
    const moves = view.mustSwitch ? [] : (req?.active?.[ri]?.moves ?? [])
    if (!view.mustSwitch && moves.length === 1 && moves[0].pp === undefined) {
      // attaque imposée (Ultralaser qui recharge, Mania, Lutte...) : sans menu, cible gardée par le simulateur
      q.push('move 1')
      return this.nextChoice(side)
    }
    view.choosing = slot
    view.trapped = req?.active?.[ri]?.trapped === true
    view.moves = this.moveViews(side, moves)
    this.emit(side)
  }

  // Abandon (FUITE, déconnexion) : l'autre joueur gagne.
  // En 2 contre 2, toute l'équipe de celui qui abandonne perd.
  forfeit(side: number, reason: DuelEndReason): void {
    if (this.finished) return
    for (let v = 0; v < this.n; v++)
      this.pushLog(v, v === side ? (reason === 'disconnect' ? msg().connLost : msg().youForfeit) : reason === 'disconnect' ? msg().disconnected(this.names[side]) : msg().forfeited(this.names[side]))
    this.finish(this.teamOf(side) === 0 ? 1 : 0, reason)
  }

  stop(): void {
    this.finished = true
    this.closeSim()
  }

  // Une seule fois : un combat fini est aussi arrêté ensuite, et fermer deux fois le simulateur est une erreur.
  private simClosed = false
  private closeSim(): void {
    if (this.simClosed) return
    this.simClosed = true
    void this.streams.omniscient.writeEnd()
  }

  private finish(winner: Side | null, reason: DuelEndReason): void {
    if (this.finished) return
    this.finished = true
    for (let v = 0; v < this.n; v++) {
      const view = this.views[v]
      view.result = winner === null ? 'draw' : this.teamOf(v) === winner ? 'win' : 'lose'
      view.moves = []
      view.mustSwitch = false
      view.waiting = false
      view.targetPrompt = undefined
      view.choosing = undefined
      this.emit(v)
    }
    this.onEnd(winner, reason)
    this.closeSim()
  }

  // Clé de meta d'un monstre depuis une ligne vue par `viewer` (équipe du lecteur = p1) : joueur réel + uid.
  private key(viewer: number, tag: string): string {
    const seen = tag.startsWith('p1') ? 0 : 1
    const player = this.playerAt(seen ^ this.teamOf(viewer), tag[2] === 'b' ? 1 : 0)
    return `${player}|${tag.slice(tag.indexOf(':') + 2)}`
  }

  // Étiquette d'un monstre depuis une ligne vue par `viewer` (lignes inversées pour l'invité).
  /** apparence du monstre de cette ligne quand sa forme a changé */
  private formeAt(viewer: number, tag: string): MonLook | undefined {
    const [player, uid] = this.key(viewer, tag).split('|')
    const mon = this.core.battle?.sides[Number(player)]?.pokemon.find((p) => p.name === uid)
    const m = this.meta.get(`${player}|${uid}`)
    const forme = mon && newForme(mon.species.id, m?.species)
    return forme ? { ...m?.look, forme } : undefined
  }

  private labelOf(viewer: number, tag: string): string {
    const k = this.key(viewer, tag)
    return this.meta.get(k)?.label ?? tag.slice(tag.indexOf(':') + 2)
  }

  // Morphing : image prise (espèce, forme), jusqu'à la prochaine entrée
  private formeLook(a: SimMon): MonLook | undefined {
    const m = this.meta.get(`${a.side.n}|${a.name}`)
    const forme = newForme(a.species.id, m?.species)
    return forme ? { ...m?.look, forme } : m?.look
  }

  private morphs = new Map<string, Pick<BattleMon, 'dexNum' | 'shiny' | 'gender' | 'look'>>()

  private activeMon(team: number, slot: Slot = 0): BattleMon | null {
    const a = this.simActive(team, slot)
    if (!a) return null
    const m = this.meta.get(`${a.side.n}|${a.name}`)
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
      ...this.morphs.get(`${a.side.n}|${a.name}`)
    }
  }

  private emit(v: number): void {
    const view = this.views[v]
    const t = this.teamOf(v)
    const own = this.multi ? this.core.battle?.sides[v]?.active[0] : this.core.battle?.sides[v]?.active[this.doubles ? (this.queues[v]?.current() ?? 0) : 0]
    view.canMega = !this.noMega && !view.waiting && !view.mustSwitch && !!own?.canMegaEvo
    view.player = this.activeMon(t)
    view.foe = this.activeMon(1 - t)
    if (this.doubles) {
      view.player2 = this.activeMon(t, 1)
      view.foe2 = this.activeMon(1 - t, 1)
    }
    this.onUpdate(v, { ...view, log: [...view.log], events: [...view.events], moves: [...view.moves], party: [...view.party] })
  }

  private pushLog(v: number, text: string): void {
    const log = this.views[v].log
    log.push(text)
    if (log.length > 60) log.shift()
  }

  private async watchAll(): Promise<void> {
    for await (const chunk of this.streams.omniscient) {
      for (const line of chunk.split('\n')) if (line.startsWith('|')) this.handleLine(line)
      if (!this.finished) for (let v = 0; v < this.n; v++) this.emit(v)
    }
  }

  private handleLine(line: string): void {
    const raw = line.split('|')
    if (raw[1] === 'win') {
      // « P1 », ou « P1 & P3 » en 2 contre 2
      const first = (raw[2] ?? '').split(' & ')[0]
      const winner: Side = first === SIM_NAMES[0] || first === SIM_NAMES[2] ? 0 : 1
      for (let v = 0; v < this.n; v++) this.pushLog(v, this.teamOf(v) === winner ? msg().otherNoMons(this.foeNames(v)) : msg().lostNoMons)
      return this.finish(winner, 'ko')
    }
    if (raw[1] === 'tie') {
      // derniers monstres des deux côtés K.O. ensemble : match nul
      for (let v = 0; v < this.n; v++) this.pushLog(v, msg().drawNoMons)
      return this.finish(null, 'ko')
    }
    if (raw[1] === 'turn') {
      for (const view of this.views) view.turn = Number(raw[2])
      return
    }
    const owner = /^p([1-4])/.exec(raw[2] ?? '')
    const by = owner ? Number(owner[1]) - 1 : -1 // joueur dont parle la ligne
    for (let v = 0; v < this.n; v++) {
      const parts = teamView(raw, this.teamOf(v))
      const opp = by >= 0 && this.teamOf(by) !== this.teamOf(v) ? this.names[by] : this.foeNames(v)
      let text = translateLine(parts, (tag) => this.labelOf(v, tag), opp, this.texts[v]?.sendsOut, msg(), this.texts[v], this.trails[v])
      // 2 contre 2 : le partenaire envoie son monstre (pas « Go ! »)
      if (by >= 0 && by !== v && this.teamOf(by) === this.teamOf(v) && (parts[1] === 'switch' || parts[1] === 'drag')) {
        const mon = this.labelOf(v, parts[2] ?? '')
        const so = this.texts[v]?.sendsOut
        text = so ? fillTrainerText(so, this.names[by], mon) : msg().sendsOut(this.names[by], mon)
      }
      if (text && parts[1] !== 'switch' && parts[1] !== 'drag') this.pushLog(v, text)
      this.pushEvent(v, parts, text)
    }
  }

  // Ligne Showdown -> événement visuel, vue par `v` (même logique que battle.ts, en simple).
  private pushEvent(v: number, parts: string[], text: string | null): void {
    const view = this.views[v]
    const kind = parts[1]
    const tag = parts[2] ?? ''
    const side: 0 | 1 = tag.startsWith('p1') ? 0 : 1
    const slot: Slot = tag[2] === 'b' ? 1 : 0 // « p1b: ... » = place de droite en double
    let ev: Omit<BattleEvent, 'seq'> | null = null
    if (kind === 'switch' || kind === 'drag') {
      const m = this.meta.get(this.key(v, tag))
      const lvl = /L(\d+)/.exec(parts[3] ?? '')
      const hp = /^(\d+)\/(\d+)(?: (\w+))?/.exec(parts[4] ?? '')
      const mon: BattleMon = {
        name: m?.label ?? tag.slice(tag.indexOf(': ') + 2),
        level: lvl ? Number(lvl[1]) : 100,
        hp: hp ? Number(hp[1]) : 1,
        maxHp: hp ? Number(hp[2]) : 1,
        status: hp?.[3] ? (hp[3] as StatusId) : undefined,
        dexNum: m?.dexNum,
        shiny: m?.shiny,
        gender: m?.gender,
        look: this.morphs.get(this.key(v, tag))?.look ?? this.formeAt(v, tag) ?? m?.look
      }
      ev = { fx: 'enter', side, text: text ?? undefined, mon }
      if (text) this.pushLog(v, text)
      const prev = side === 0 ? (slot === 1 ? view.player2 : view.player) : slot === 1 ? view.foe2 : view.foe
      if (prev && prev.hp > 0 && prev.name !== mon.name) {
        if (side === 0) {
          const r = prev.hp / Math.max(1, prev.maxHp)
          const tpl = this.texts[v]?.recall
          ev.recallText = tpl && tpl.length >= 4 ? fillText(tpl[r > 0.8 ? 3 : r > 0.5 ? 2 : r > 0.25 ? 1 : 0], { mon: prev.name }) : `${prev.name}, reviens !`
        } else {
          const opp = this.names[this.playerAt(1 ^ this.teamOf(v), slot)]
          const rt = this.texts[v]?.retires
          ev.recallText = rt ? fillTrainerText(rt, opp, prev.name) : `${opp} retire ${prev.name} !`
          ev.recalled = prev
        }
      }
    } else if (kind === 'move') {
      const mv = this.dex.moves.get(parts[3] ?? '')
      ev = { fx: 'move', side, text: text ?? undefined, moveName: parts[3], moveType: mv.exists ? mv.type : undefined, moveNum: mv.exists ? mv.num : undefined }
      const tgt = parts[4] ?? ''
      if (this.doubles && /^p[12][ab]/.test(tgt)) {
        ev.targetSide = tgt.startsWith('p1') ? 0 : 1
        ev.targetSlot = tgt[2] === 'b' ? 1 : 0
      }
    } else if (kind === '-damage' || kind === '-heal' || kind === '-sethp') {
      const m = /^(\d+)\/(\d+)/.exec(parts[3] ?? '')
      const frac = m ? Number(m[1]) / Math.max(1, Number(m[2])) : parts[3]?.startsWith('0') ? 0 : undefined
      if (frac !== undefined) ev = { fx: kind === '-damage' ? 'hit' : kind === '-heal' ? 'heal' : 'hp', side, frac, text: text ?? undefined }
    } else if (kind === '-mega') {
      const m = this.meta.get(this.key(v, tag))
      const look = this.formeAt(v, tag)
      const name = m?.label ?? tag.slice(tag.indexOf(':') + 2)
      ev = { fx: 'mega', side, text: tr(`L'énergie de la Méga-Gemme réagit : ${name} méga-évolue !`, `The Mega Stone reacts: ${name} Mega Evolves!`), ...(m && look ? { mon: { dexNum: m.dexNum, shiny: m.shiny, gender: m.gender, look } as BattleMon } : {}) }
      this.pushLog(v, ev.text!)
    } else if (kind === 'faint') ev = { fx: 'faint', side, text: text ?? undefined }
    else if (kind === '-status') ev = { fx: 'status', side, status: parts[3] as StatusId, text: text ?? undefined }
    else if (kind === '-boost' || kind === '-unboost') {
      const n = Number(parts[4] ?? 1)
      ev = { fx: 'stat', side, up: kind === '-boost', text: text ?? undefined, animArg: n > 0 ? statAnimArg(kind === '-boost', n, parts[3] ?? 'atk') : undefined }
    } else if ((kind === '-supereffective' || kind === '-resisted') && view.events.length > 0) {
      const last = view.events[view.events.length - 1]
      if (last.fx === 'hit') last.eff = kind === '-supereffective' ? 1 : -1
    } else if (kind === '-crit' && view.events.length > 0) view.events[view.events.length - 1].crit = true
    if (!ev && text) ev = { fx: 'text', side, text }
    const sa = statusAnimFor(kind, parts)
    if (sa) {
      if (!ev) ev = { fx: 'text', side }
      ev.statusAnim = sa
    }
    const ds = dsFxFor(kind, parts)
    if (ds) {
      if (!ev) ev = { fx: 'text', side }
      ev.dsFx = ds
      // Vampigraine : la graine va vers le lanceur ([of])
      const of = /^p([12])([ab])/.exec(parts.find((p) => p.startsWith('[of] '))?.slice(5) ?? '')
      if (ds === DS_FX.leechSeed && of) (ev.targetSide = of[1] === '1' ? 0 : 1), (ev.targetSlot = of[2] === 'b' ? 1 : 0)
    }
    if (!ev) return
    if (kind === 'switch' || kind === 'drag') this.morphs.delete(this.key(v, tag))
    if (kind === '-transform') {
      const target = this.key(v, parts[3] ?? '')
      const from = this.morphs.get(target) ?? this.meta.get(target)
      if (from) {
        const form = { dexNum: from.dexNum, shiny: from.shiny, gender: this.meta.get(this.key(v, tag))?.gender, look: from.look }
        this.morphs.set(this.key(v, tag), form)
        ev = { ...(ev ?? { fx: 'text', side }), mon: form as BattleMon }
      }
    }
    if (slot === 1 && /^p[12]b/.test(tag)) ev.slot = 1
    view.events.push({ ...ev, seq: ++this.seq[v] })
    if (view.events.length > 80) view.events.shift()
  }

  private stream(player: number) {
    return [this.streams.p1, this.streams.p2, this.streams.p3, this.streams.p4][player]
  }

  private async watchPlayer(side: number): Promise<void> {
    const stream = this.stream(side)
    for await (const chunk of stream) {
      let req = parseReq(chunk)
      const view = this.views[side]
      if (!req && chunk.includes('|error|') && this.lastReq[side] && !this.finished) {
        // choix refusé : attaque imposée -> le simulateur choisit ; sinon on rouvre le menu
        if (this.autoSent[side]) {
          this.autoSent[side] = false
          void stream.write('default')
          continue
        }
        this.pushLog(side, msg().notNow)
        req = this.lastReq[side]
      }
      if (!req || req.wait || this.finished) continue
      this.lastReq[side] = req
      this.autoSent[side] = false
      view.party = (req.side?.pokemon ?? []).map((m) => this.member(side, m))
      if (this.doubles) {
        this.doublesRequest(side, req)
        continue
      }
      view.trapped = req.active?.[0]?.trapped === true
      const mustSwitch = !!req.forceSwitch?.[0]
      const moves = mustSwitch ? [] : (req.active?.[0]?.moves ?? [])
      // attaque imposée (Ultralaser qui recharge, Mania, Lutte...) : jouée sans menu
      if (!mustSwitch && moves.length === 1 && moves[0].pp === undefined) {
        this.autoSent[side] = true
        this.send(side, 'move 1')
        continue
      }
      view.moves = this.moveViews(side, moves)
      view.mustSwitch = mustSwitch
      view.waiting = false
      this.emit(side)
    }
  }

  private member(side: number, m: ReqMon): PartyMember {
    const uid = m.ident.slice(m.ident.indexOf(':') + 2)
    const meta = this.meta.get(`${side}|${uid}`)
    const level = /L(\d+)/.exec(m.details)
    const cond = /^(\d+)(?:\/(\d+))?(?: (\w+))?/.exec(m.condition)
    const fainted = m.condition.includes('fnt')
    return {
      name: meta?.label ?? uid,
      level: level ? Number(level[1]) : 100,
      hp: fainted ? 0 : Number(cond?.[1] ?? 0),
      maxHp: Number(cond?.[2] ?? 1),
      status: cond?.[3] && cond[3] !== 'fnt' ? (cond[3] as StatusId) : undefined,
      active: m.active,
      fainted,
      dexNum: meta?.dexNum,
      shiny: meta?.shiny,
      look: meta?.look
    }
  }

  private moveViews(side: number, moves: ReqMove[]): BattleView['moves'] {
    // efficacité contre l'adversaire (en double : seulement si elle est la même sur les deux)
    const t = 1 - this.teamOf(side)
    const foes = [this.simActive(t, 0), this.simActive(t, 1)].filter((p): p is SimMon => !!p && !p.fainted && p.hp > 0)
    return moves.map((m) => {
      const dm = this.dex.moves.get(m.id ?? m.move)
      let mult: number | undefined
      if (foes.length > 0 && dm.category !== 'Status') {
        const mults = foes.map((f) => (this.dex.getImmunity(dm.type, f.getTypes()) ? 2 ** this.dex.getEffectiveness(dm.type, f.getTypes()) : 0))
        if (mults.every((x) => x === mults[0])) mult = mults[0]
      }
      return { name: m.move, pp: m.pp ?? 0, maxPp: m.maxpp ?? 0, disabled: !!m.disabled, type: dm.type, mult, power: dm.basePower, accuracy: dm.accuracy === true ? 0 : dm.accuracy }
    })
  }

  private send(side: number, command: string): void {
    const view = this.views[side]
    view.waiting = true
    view.moves = []
    this.emit(side)
    void this.stream(side).write(command)
  }
}

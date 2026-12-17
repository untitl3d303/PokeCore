// Combat entre joueurs : un seul simulateur @pkmn/sim, chez celui qui a proposé (l'autorité).
// Deux côtés humains ; chaque joueur reçoit SA vue (BattleView) : pour l'invité, p1 et p2 sont inversés,
// si bien que l'écran de combat existant s'affiche tel quel (son monstre de dos, l'autre de face).
import { msg } from './gameLang'
import { BattleStreams, Teams } from '@pkmn/sim'
import type { BattleAction, BattleEvent, BattleMon, BattleView, PartyMember, StatusId } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { monToken, type DuelEndReason, type Side } from '@shared/coop/duel'
import { fillText, fillTrainerText, type BattleTexts } from '@shared/battleTexts'
import { DS_FX, dsFxFor, statAnimArg, statusAnimFor } from '@shared/battleAnims'
import { translateLine } from './battleText'
import { AbilityTrail } from './battleAbility'
import { orderParty, restoreSide, toSet } from './battleSetup'
import { battleFormat, gameDex } from './gameData'

interface ReqMove {
  move: string
  id: string
  pp?: number
  maxpp?: number
  disabled?: boolean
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
}

const SIM_NAMES = ['P1', 'P2'] as const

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
  private views: [BattleView, BattleView] = [emptyView(), emptyView()]
  private lastReq: [Req | null, Req | null] = [null, null]
  private autoSent: [boolean, boolean] = [false, false]
  private seq: [number, number] = [0, 0]
  private finished = false
  texts: [BattleTexts | null, BattleTexts | null] = [null, null] // phrases de la ROM, par joueur (null = phrases par défaut : rien de la ROM vers l'invité)
  private trails = [new AbilityTrail(), new AbilityTrail()] // messages des talents (Intimidation...), un suivi par joueur

  constructor(
    private names: [string, string], // noms affichés des deux joueurs
    private onUpdate: (side: Side, view: BattleView) => void,
    private onEnd: (winner: Side, reason: DuelEndReason) => void
  ) {}

  get done(): boolean {
    return this.finished
  }

  async start(teams: [StoredMon[], StoredMon[]]): Promise<void> {
    const ordered = teams.map((t) => orderParty(t)) as [StoredMon[], StoredMon[]]
    ordered.forEach((team, side) => {
      for (const p of team) {
        const sp = gameDex.species.get(p.species)
        // nom d'espèce en jeton : chaque joueur le traduit avec sa ROM (untoken)
        this.meta.set(`${side}|${p.uid}`, { label: p.nickname || monToken(sp.num), dexNum: sp.num, shiny: p.shiny, gender: p.gender === 'M' || p.gender === 'F' ? p.gender : undefined })
      }
    })
    for (const v of [0, 1] as const) {
      const tx = this.texts[v]
      const t = tx?.wants ? fillTrainerText(tx.wants, this.names[v === 0 ? 1 : 0]) : `${this.names[v === 0 ? 1 : 0]} veut se battre !`
      this.pushLog(v, t)
      this.views[v].events.push({ seq: ++this.seq[v], fx: 'text', side: 1, text: t })
    }
    void this.watchAll()
    void this.watchPlayer(0)
    void this.watchPlayer(1)
    await this.streams.omniscient.write(
      `>start ${JSON.stringify({ formatid: battleFormat })}\n` + `>player p1 ${JSON.stringify({ name: SIM_NAMES[0], team: Teams.pack(ordered[0].map(toSet)) })}`
    )
    if (this.core.battle) restoreSide(this.core.battle, 0, ordered[0])
    await this.streams.omniscient.write(`>player p2 ${JSON.stringify({ name: SIM_NAMES[1], team: Teams.pack(ordered[1].map(toSet)) })}`)
    if (this.core.battle) restoreSide(this.core.battle, 1, ordered[1])
  }

  getView(side: Side): BattleView {
    return this.views[side]
  }

  // Choix d'un joueur (attaque, changement, abandon). Ignoré s'il n'a pas la main.
  act(side: Side, action: BattleAction): void {
    if (this.finished) return
    if (action.type === 'run') return this.forfeit(side, 'forfeit')
    const v = this.views[side]
    if (v.waiting) return
    if (action.type === 'move') {
      const m = v.moves[action.index]
      if (v.mustSwitch || !m) return
      if (m.disabled) {
        this.pushLog(side, msg().disabled(m.name))
        return this.emit(side)
      }
      return this.send(side, `move ${action.index + 1}`)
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

  // Abandon (FUITE, déconnexion) : l'autre joueur gagne.
  forfeit(side: Side, reason: DuelEndReason): void {
    if (this.finished) return
    const other: Side = side === 0 ? 1 : 0
    this.pushLog(side, reason === 'disconnect' ? msg().connLost : msg().youForfeit)
    this.pushLog(other, reason === 'disconnect' ? msg().disconnected(this.names[side]) : msg().forfeited(this.names[side]))
    this.finish(other, reason)
  }

  stop(): void {
    this.finished = true
    void this.streams.omniscient.writeEnd()
  }

  private finish(winner: Side, reason: DuelEndReason): void {
    if (this.finished) return
    this.finished = true
    for (const v of [0, 1] as const) {
      const view = this.views[v]
      view.result = v === winner ? 'win' : 'lose'
      view.moves = []
      view.mustSwitch = false
      view.waiting = false
      this.emit(v)
    }
    this.onEnd(winner, reason)
    void this.streams.omniscient.writeEnd()
  }

  private key(realSide: Side, tag: string): string {
    return `${realSide}|${tag.slice(tag.indexOf(':') + 2)}`
  }

  // Étiquette d'un monstre depuis une ligne vue par `viewer` (lignes inversées pour l'invité).
  private labelOf(viewer: Side, tag: string): string {
    const seen: Side = tag.startsWith('p1') ? 0 : 1
    const real = (seen ^ viewer) as Side
    const k = this.key(real, tag)
    return this.meta.get(k)?.label ?? tag.slice(tag.indexOf(':') + 2)
  }

  private activeMon(real: Side): BattleMon | null {
    const a = this.core.battle?.sides[real].active[0]
    if (!a) return null
    const m = this.meta.get(`${real}|${a.name}`)
    return {
      name: m?.label ?? a.name,
      level: a.level,
      hp: a.hp,
      maxHp: a.maxhp,
      status: a.status ? (String(a.status) as StatusId) : undefined,
      dexNum: m?.dexNum,
      shiny: m?.shiny,
      gender: m?.gender
    }
  }

  private emit(v: Side): void {
    const view = this.views[v]
    view.player = this.activeMon(v)
    view.foe = this.activeMon(v === 0 ? 1 : 0)
    this.onUpdate(v, { ...view, log: [...view.log], events: [...view.events], moves: [...view.moves], party: [...view.party] })
  }

  private pushLog(v: Side, text: string): void {
    const log = this.views[v].log
    log.push(text)
    if (log.length > 60) log.shift()
  }

  private async watchAll(): Promise<void> {
    for await (const chunk of this.streams.omniscient) {
      for (const line of chunk.split('\n')) if (line.startsWith('|')) this.handleLine(line)
      if (!this.finished) {
        this.emit(0)
        this.emit(1)
      }
    }
  }

  private handleLine(line: string): void {
    const raw = line.split('|')
    if (raw[1] === 'win') {
      const winner: Side = raw[2] === SIM_NAMES[0] ? 0 : 1
      this.pushLog(winner === 0 ? 1 : 0, msg().lostNoMons)
      this.pushLog(winner, msg().otherNoMons(this.names[winner === 0 ? 1 : 0]))
      return this.finish(winner, 'ko')
    }
    if (raw[1] === 'turn') {
      this.views[0].turn = this.views[1].turn = Number(raw[2])
      return
    }
    for (const v of [0, 1] as const) {
      const parts = v === 0 ? raw : swapSides(raw)
      const opp = this.names[v === 0 ? 1 : 0]
      const text = translateLine(parts, (tag) => this.labelOf(v, tag), opp, this.texts[v]?.sendsOut, msg(), this.texts[v], this.trails[v])
      if (text && parts[1] !== 'switch' && parts[1] !== 'drag') this.pushLog(v, text)
      this.pushEvent(v, parts, text)
    }
  }

  // Ligne Showdown -> événement visuel, vue par `v` (même logique que battle.ts, en simple).
  private pushEvent(v: Side, parts: string[], text: string | null): void {
    const view = this.views[v]
    const kind = parts[1]
    const tag = parts[2] ?? ''
    const side: 0 | 1 = tag.startsWith('p1') ? 0 : 1
    let ev: Omit<BattleEvent, 'seq'> | null = null
    if (kind === 'switch' || kind === 'drag') {
      const real = (side ^ v) as Side
      const m = this.meta.get(this.key(real, tag))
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
        gender: m?.gender
      }
      ev = { fx: 'enter', side, text: text ?? undefined, mon }
      if (text) this.pushLog(v, text)
      const prev = side === 0 ? view.player : view.foe
      if (prev && prev.hp > 0 && prev.name !== mon.name) {
        if (side === 0) {
          const r = prev.hp / Math.max(1, prev.maxHp)
          const tpl = this.texts[v]?.recall
          ev.recallText = tpl && tpl.length >= 4 ? fillText(tpl[r > 0.8 ? 3 : r > 0.5 ? 2 : r > 0.25 ? 1 : 0], { mon: prev.name }) : `${prev.name}, reviens !`
        } else {
          const opp = this.names[v === 0 ? 1 : 0]
          const rt = this.texts[v]?.retires
          ev.recallText = rt ? fillTrainerText(rt, opp, prev.name) : `${opp} retire ${prev.name} !`
          ev.recalled = prev
        }
      }
    } else if (kind === 'move') {
      const mv = gameDex.moves.get(parts[3] ?? '')
      ev = { fx: 'move', side, text: text ?? undefined, moveName: parts[3], moveType: mv.exists ? mv.type : undefined, moveNum: mv.exists ? mv.num : undefined }
    } else if (kind === '-damage' || kind === '-heal') {
      const m = /^(\d+)\/(\d+)/.exec(parts[3] ?? '')
      const frac = m ? Number(m[1]) / Math.max(1, Number(m[2])) : parts[3]?.startsWith('0') ? 0 : undefined
      if (frac !== undefined) ev = { fx: kind === '-damage' ? 'hit' : 'heal', side, frac, text: text ?? undefined }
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
    view.events.push({ ...ev, seq: ++this.seq[v] })
    if (view.events.length > 80) view.events.shift()
  }

  private async watchPlayer(side: Side): Promise<void> {
    const stream = side === 0 ? this.streams.p1 : this.streams.p2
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

  private member(side: Side, m: ReqMon): PartyMember {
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
      shiny: meta?.shiny
    }
  }

  private moveViews(side: Side, moves: ReqMove[]): BattleView['moves'] {
    const foe = this.core.battle?.sides[side === 0 ? 1 : 0].active[0]
    return moves.map((m) => {
      const dm = gameDex.moves.get(m.id ?? m.move)
      let mult: number | undefined
      if (foe && !foe.fainted && foe.hp > 0 && dm.category !== 'Status') {
        mult = gameDex.getImmunity(dm.type, foe.getTypes()) ? 2 ** gameDex.getEffectiveness(dm.type, foe.getTypes()) : 0
      }
      return { name: m.move, pp: m.pp ?? 0, maxPp: m.maxpp ?? 0, disabled: !!m.disabled, type: dm.type, mult, power: dm.basePower, accuracy: dm.accuracy === true ? 0 : dm.accuracy }
    })
  }

  private send(side: Side, command: string): void {
    const view = this.views[side]
    view.waiting = true
    view.moves = []
    this.emit(side)
    void (side === 0 ? this.streams.p1 : this.streams.p2).write(command)
  }
}

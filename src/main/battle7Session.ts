// Une partie de 7e génération : le simulateur de Showdown, les choix des deux camps et le journal typé.
import { Battle, type PRNGSeed } from '@pkmn/sim'
import type { Names7 } from '@shared/battle7Text'
import type { End7Reason, Event7, Mode7, Request7, Set7, Side7, SlotChoice7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { dex7 } from './battle7Data'
import { choiceString, request7 } from './battle7Choices'
import { Log7 } from './battle7Log'
import { say } from './battle7Say'
import { DEFAULT_LEVEL7, normalizeSet, teamProblems } from './battle7Team'

export interface Options7 {
  mode: Mode7
  teams: Record<Side7, Set7[]>
  names: Names7
  seed?: number // même graine et mêmes choix = même combat
  canRun?: boolean
  maxTurns?: number
}

const ZERO = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const ALL31 = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }

function simSet(set: Set7, slot: number) {
  const s = normalizeSet(set)
  const species = dex7.species.get(s.species)
  return {
    name: String(slot), nick: s.nickname, species: species.name, level: s.level ?? DEFAULT_LEVEL7,
    moves: s.moves.map((m) => dex7.moves.get(m).id as string),
    ability: dex7.abilities.get(s.ability || species.abilities[0]).name,
    item: s.item ? dex7.items.get(s.item).name : '', nature: s.nature ? dex7.natures.get(s.nature).name : 'Serious',
    gender: s.gender ?? '', shiny: !!s.shiny, evs: { ...ZERO, ...s.evs }, ivs: { ...ALL31, ...s.ivs }, happiness: 255
  }
}

export class Battle7 {
  readonly battle: Battle
  readonly log: Log7
  over = false
  winner: Side7 | null = null
  private waiting: Partial<Record<Side7, string>> = {}
  private sent = 0

  constructor(private readonly opts: Options7) {
    for (const side of ['p1', 'p2'] as const) {
      const bad = teamProblems(opts.teams[side])
      if (bad.length) throw new Error(bad.join(' '))
    }
    const teams = { p1: opts.teams.p1.map(normalizeSet), p2: opts.teams.p2.map(normalizeSet) }
    const n = opts.seed === undefined ? undefined : opts.seed >>> 0
    this.battle = new Battle({
      formatid: `gen7${opts.mode === 'doubles' ? 'doubles' : ''}customgame@@@!Team Preview` as never,
      seed: (n === undefined ? undefined : `${n & 0xffff},${n >>> 16},${(n * 7919) & 0xffff},1`) as PRNGSeed | undefined
    })
    this.battle.setPlayer('p1', { name: 'p1', team: teams.p1.map(simSet) as never })
    this.battle.setPlayer('p2', { name: 'p2', team: teams.p2.map(simSet) as never })
    this.log = new Log7(this.battle, opts.names, teams)
    this.log.push({ type: 'start', mode: opts.mode, teams: { p1: this.log.team('p1'), p2: this.log.team('p2') } })
    this.log.pump()
  }

  get events(): Event7[] {
    return this.log.events
  }

  /** Les événements pas encore envoyés. */
  take(): Event7[] {
    const out = this.log.events.slice(this.sent)
    this.sent = this.log.events.length
    return out
  }

  /** Ce que ce camp doit décider maintenant ; null = rien (il attend, ou c'est fini). */
  request(side: Side7): Request7 | null {
    if (this.over || this.waiting[side] !== undefined) return null
    return request7(this.battle, side, this.opts.names, !!this.opts.canRun && side === 'p1')
  }

  /** Choix d'un camp (un par place). Le tour se joue quand tous les camps attendus ont choisi. */
  choose(side: Side7, choice: SlotChoice7[]): { ok: true } | { ok: false; error: string } {
    const request = this.request(side)
    if (!request) return { ok: false, error: tr('Rien à choisir.', 'Nothing to choose.') }
    const made = choiceString(this.battle, request, choice)
    if (!made.ok) return made
    this.waiting[side] = made.text
    const other: Side7 = side === 'p1' ? 'p2' : 'p1'
    if (this.request(other)) return { ok: true }
    return this.commit()
  }

  private commit(): { ok: true } | { ok: false; error: string } {
    const chosen = Object.entries(this.waiting) as [Side7, string][]
    this.waiting = {}
    for (const [side, text] of chosen) {
      if (!this.battle.choose(side, text)) {
        // piégé sans le savoir, attaque bloquée par un talent caché : la demande est mise à jour, on rechoisit
        for (const s of this.battle.sides) s.clearChoice()
        return { ok: false, error: tr('Ce choix est refusé.', 'This choice is not allowed.') }
      }
    }
    this.log.pump()
    if (this.battle.ended) this.close((this.battle.winner as Side7) || null)
    else if (this.battle.turn > (this.opts.maxTurns ?? 300)) this.end(this.leader(), 'limit')
    return { ok: true }
  }

  private leader(): Side7 | null {
    const left = (s: Side7): number => this.log.team(s).reduce((a, m) => a + m.hp / m.maxHp, 0)
    const d = left('p1') - left('p2')
    return d > 0 ? 'p1' : d < 0 ? 'p2' : null
  }

  private close(winner: Side7 | null): void {
    this.over = true
    this.winner = winner
  }

  private end(winner: Side7 | null, reason: End7Reason): void {
    this.close(winner)
    this.log.push({ type: 'end', winner, reason }, say.end(winner, reason))
  }

  forfeit(side: Side7): void {
    if (!this.over) this.end(side === 'p1' ? 'p2' : 'p1', 'forfeit')
  }

  /** Fuite (combat sauvage seulement). */
  run(): boolean {
    if (this.over || !this.opts.canRun) return false
    this.end(null, 'run')
    return true
  }
}

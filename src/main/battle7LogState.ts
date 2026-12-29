// État suivi pendant la lecture du journal du simulateur : fiches des monstres, places, stats, événements émis.
import type { Battle } from '@pkmn/sim'
import type { Names7 } from '@shared/battle7Text'
import type { Cause7, Event7, Event7Body, Forme7, Mon7, Ref7, Set7, Side7, Stat7, Status7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { dex7, formeOf, named } from './battle7Data'
import { say } from './battle7Say'

export type MoveEvent = Extract<Event7, { type: 'move' }>
export const NONE: Cause7 = { kind: 'move', id: '', name: '' }

export class LogState7 {
  readonly events: Event7[] = []
  readonly mons = new Map<string, Mon7>()
  protected at: Record<string, string> = {} // place (p1a) -> uid
  protected boosts: Record<string, Partial<Record<Stat7, number>>> = {}
  protected move: MoveEvent | null = null
  protected flags: Record<string, { crit?: boolean; effect?: 'super' | 'resisted' }> = {}
  protected pending: Record<string, { from: Forme7; to: Forme7 }> = {}
  protected zed = false

  constructor(protected battle: Battle, protected names: Names7, teams: Record<Side7, Set7[]>) {
    for (const side of battle.sides) {
      const id = side.id as Side7
      for (const p of side.pokemon) {
        const slot = Number(p.name)
        const set = teams[id][slot]
        const forme = formeOf(p.species.id, names)
        this.mons.set(`${id}-${slot}`, {
          ...forme, uid: `${id}-${slot}`, side: id, slot, name: set.nickname || names.species(dex7.species.get(set.species).id), level: p.level,
          gender: (p.gender === 'M' || p.gender === 'F' ? p.gender : '') as Mon7['gender'], shiny: !!set.shiny, hp: p.maxhp, maxHp: p.maxhp, status: '',
          item: set.item ? named('item', set.item, names) : null, ability: named('ability', p.baseAbility, names)
        })
      }
    }
  }

  team(side: Side7): Mon7[] {
    return [...this.mons.values()].filter((m) => m.side === side).sort((a, b) => a.slot - b.slot).map((m) => ({ ...m }))
  }

  push(body: Event7Body, text = ''): Event7 {
    const e = { ...body, seq: this.events.length, text } as Event7
    this.events.push(e)
    return e
  }

  protected sim(mon: Mon7) {
    return this.battle.sides[mon.side === 'p1' ? 0 : 1].pokemon.find((p) => p.name === String(mon.slot))
  }

  // « p1a: 0 » -> monstre et place.
  protected ref(ident: string): { ref: Ref7; mon: Mon7; spot: string } {
    const [head, name] = [ident.slice(0, ident.indexOf(':')), ident.slice(ident.indexOf(':') + 2)]
    const side = head.slice(0, 2) as Side7
    const mon = this.mons.get(`${side}-${Number(name)}`)!
    let pos = head.length > 2 ? head.charCodeAt(2) - 97 : -1
    if (pos < 0) {
      const spot = Object.keys(this.at).find((k) => this.at[k] === mon.uid)
      pos = spot ? spot.charCodeAt(2) - 97 : -1
    }
    return { ref: { side, pos, uid: mon.uid, name: mon.name }, mon, spot: `${side}${'ab'[pos] ?? ''}` }
  }

  protected cause(tags: string[]): Cause7 {
    const from = tags.find((t) => t.startsWith('[from] '))?.slice(7)
    if (!from) return NONE
    const m = /^(item|ability|move): (.+)$/.exec(from)
    if (m) {
      const kind = m[1] as 'item' | 'ability' | 'move'
      return { kind, ...named(kind, m[2], this.names) }
    }
    const id = dex7.moves.get(from).id || from.toLowerCase().replace(/[^a-z0-9]/g, '')
    const status: Record<string, string> = { brn: tr('brûlure', 'burn'), psn: 'poison', tox: 'poison', confusion: 'confusion', recoil: tr('contrecoup', 'recoil') }
    if (status[id]) return { kind: 'status', id, name: status[id] }
    const dm = dex7.moves.get(from)
    if (dm.exists) return { kind: dm.weather ? 'weather' : 'move', id: dm.id, name: this.names.move(dm.id) }
    const da = dex7.abilities.get(from)
    if (da.exists) return { kind: 'ability', ...named('ability', da.id, this.names) }
    return { kind: 'other', id, name: from }
  }

  // « 140/180 brn » ou « 0 fnt ».
  protected health(text: string, mon: Mon7): { hp: number; maxHp: number; status: Status7 } {
    const [value, status] = text.split(' ')
    const [hp, max] = value.split('/').map(Number)
    return { hp: Math.max(0, hp), maxHp: max || mon.maxHp, status: (status === 'fnt' ? '' : (status ?? '')) as Status7 }
  }

  protected effectName(raw: string): { id: string; name: string } {
    const bare = raw.replace(/^(move|ability|item): /, '')
    const m = dex7.moves.get(bare)
    if (m.exists) return { id: m.id, name: this.names.move(m.id) }
    const a = dex7.abilities.get(bare)
    if (a.exists) return { id: a.id, name: this.names.ability(a.id) }
    return { id: bare.toLowerCase().replace(/[^a-z0-9]/g, ''), name: bare }
  }

  protected flush(): void {
    for (const [uid, p] of Object.entries(this.pending)) {
      const mon = this.mons.get(uid)!
      const spot = Object.keys(this.at).find((k) => this.at[k] === uid)
      delete this.pending[uid]
      if (!mon.hp) continue // retour à la forme de base après un K.O. : rien à montrer
      this.push({ type: 'forme', who: { side: mon.side, pos: spot ? spot.charCodeAt(2) - 97 : -1, uid, name: mon.name }, from: p.from, to: p.to, mon: { ...mon } }, say.forme(mon.name))
    }
  }

  protected become(mon: Mon7, species: string): void {
    const from = formeOf(mon.species, this.names, mon.types)
    const to = formeOf(species, this.names)
    Object.assign(mon, to)
    this.pending[mon.uid] = { from, to }
  }

  protected hitOf(target: Ref7): MoveEvent['hits'][number] | null {
    if (!this.move || target.uid === this.move.who.uid) return null
    let hit = this.move.hits.find((h) => h.target.uid === target.uid)
    if (!hit) this.move.hits.push((hit = { target, effect: 'normal' }))
    return hit
  }

  protected stat(who: Ref7, spot: string, stat: Stat7, next: number): void {
    const now = (this.boosts[spot] ??= {})[stat] ?? 0
    if (next === now) return
    this.boosts[spot][stat] = next
    this.push({ type: 'boost', who, stat, delta: next - now, stage: next }, say.boost(who.name, stat, next - now))
  }
}

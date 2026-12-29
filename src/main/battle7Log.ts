// Lit le journal du simulateur et en fait les événements typés (contrat : docs/battle7-evenements.md).
import { WEATHER7 } from '@shared/battle7Text'
import type { Ref7, Side7, Stat7, Status7 } from '@shared/battle7Types'
import { dex7, formeOf, named } from './battle7Data'
import { LogState7, NONE, type MoveEvent } from './battle7LogState'
import { say } from './battle7Say'

export class Log7 extends LogState7 {
  private read = 0

  /** Lit les lignes nouvelles. Une ligne « split » est suivie de la version privée (PV exacts) puis publique. */
  pump(): void {
    const log = this.battle.log
    while (this.read < log.length) {
      let line = log[this.read++]
      if (line.startsWith('|split|')) {
        line = log[this.read]
        this.read += 2
      }
      this.line(line)
    }
    this.flush()
  }

  private line(line: string): void {
    const [, tag, a = '', b = '', c = '', ...rest] = line.split('|')
    const tags = [b, c, ...rest].filter((t) => t.startsWith('['))
    if (tag !== '-mega' && tag !== '-primal' && tag !== '-burst') this.flush()
    switch (tag) {
      case '':
      case 'upkeep':
        this.move = null
        return
      case 'turn':
        this.move = null
        this.push({ type: 'turn', turn: Number(a) }, say.turn(Number(a)))
        return
      case 'switch':
      case 'drag':
      case 'replace': {
        this.move = null
        const side = a.slice(0, 2) as Side7
        const mon = this.mons.get(`${side}-${Number(a.slice(a.indexOf(':') + 2))}`)!
        const pos = a.charCodeAt(2) - 97
        const spot = a.slice(0, 3)
        const before = this.at[spot] ? this.mons.get(this.at[spot])! : null
        if (before && before !== mon && before.hp > 0 && tag === 'switch') this.push({ type: 'leave', who: { side, pos, uid: before.uid, name: before.name } }, say.leave(before.name))
        this.at[spot] = mon.uid
        if (tag !== 'replace') this.boosts[spot] = {}
        const species = dex7.species.get(b.split(', ')[0])
        if (species.exists && species.id !== mon.species) Object.assign(mon, formeOf(species.id, this.names))
        else Object.assign(mon, formeOf(mon.species, this.names)) // types d'origine après un changement de type
        if (c && !c.startsWith('[')) Object.assign(mon, this.health(c, mon))
        else if (before) {
          // Illusion brisée : la ligne ne redit pas les PV. Ceux affichés passent au vrai monstre, le modèle retrouve les siens.
          Object.assign(mon, { hp: before.hp, maxHp: before.maxHp, status: before.status })
          const real = this.sim(before)
          if (real) Object.assign(before, { hp: real.hp, maxHp: real.maxhp, status: real.status })
        }
        const own = this.sim(mon)
        if (own && tag !== 'replace') mon.ability = named('ability', own.baseAbility, this.names) // Calque et autres : oubliés en sortant
        this.push({ type: 'enter', who: { side, pos, uid: mon.uid, name: mon.name }, mon: { ...mon }, forced: tag === 'drag' }, tag === 'replace' ? '' : say.enter(mon.name, side, tag === 'drag'))
        return
      }
      case 'move': {
        const who = this.ref(a).ref
        const m = dex7.moves.get(b)
        const spread = tags.find((t) => t.startsWith('[spread]'))?.slice(9)
        const at = (spot: string): Ref7 | null => {
          const mon = this.at[spot] ? this.mons.get(this.at[spot]) : null
          return mon ? { side: mon.side, pos: spot.charCodeAt(2) - 97, uid: mon.uid, name: mon.name } : null
        }
        const targets = spread !== undefined ? spread.split(',').map(at).filter((x): x is Ref7 => !!x) : c.startsWith('p') ? [this.ref(c).ref] : []
        const z = !!m.isZ || this.zed
        this.zed = false
        const name = m.isZ || !z ? this.names.move(m.id) : `Z-${this.names.move(m.id)}`
        this.move = this.push({
          type: 'move', who, move: { id: m.id, num: m.num, name, type: m.type, category: m.category, power: m.basePower, z },
          targets, hits: targets.filter((t) => t.uid !== who.uid).map((t) => ({ target: t, effect: 'normal' as const })), failed: false
        }, say.move(who.name, name)) as MoveEvent
        return
      }
      case '-supereffective':
      case '-resisted':
      case '-crit': {
        const { ref } = this.ref(a)
        const flag = (this.flags[ref.uid] ??= {})
        if (tag === '-crit') flag.crit = true
        else flag.effect = tag === '-resisted' ? 'resisted' : 'super'
        const hit = this.hitOf(ref)
        if (hit) {
          if (flag.crit) hit.crit = true
          if (flag.effect) hit.effect = flag.effect
        }
        return
      }
      case '-damage':
      case '-heal':
      case '-sethp': {
        const { ref, mon } = this.ref(a)
        const next = this.health(b, mon)
        const from = mon.hp
        Object.assign(mon, next)
        const cause = this.cause(tags)
        const flag = cause === NONE ? this.flags[ref.uid] : undefined
        delete this.flags[ref.uid]
        if (cause === NONE && tag === '-damage') this.hitOf(ref)
        const text = tag === '-heal' ? say.heal(mon.name) : tag === '-damage' ? [say.hit(flag?.effect ?? 'normal', !!flag?.crit), say.hurt(mon.name, cause)].filter(Boolean).join(' ') : ''
        this.push({ type: 'hp', who: ref, from, to: next.hp, maxHp: next.maxHp, status: next.status, cause, crit: flag?.crit, effect: flag?.effect }, text)
        return
      }
      case '-miss': {
        const target = b.startsWith('p') ? this.ref(b).ref : null
        const hit = target && this.hitOf(target)
        if (hit) hit.missed = true
        this.push({ type: 'fail', who: target, reason: 'miss' }, say.miss(target?.name ?? this.ref(a).ref.name))
        return
      }
      case '-immune': {
        const { ref } = this.ref(a)
        const hit = this.hitOf(ref)
        if (hit) hit.effect = 'immune'
        this.push({ type: 'fail', who: ref, reason: 'immune' }, say.immune(ref.name))
        return
      }
      case '-fail':
      case '-notarget': {
        const who = a.startsWith('p') ? this.ref(a).ref : null
        if (this.move) this.move.failed = true
        this.push({ type: 'fail', who, reason: 'fail' }, say.fail(who?.name ?? '', 'fail'))
        return
      }
      case '-block': {
        const { ref } = this.ref(a)
        const hit = this.hitOf(ref)
        if (hit) hit.blocked = true
        this.push({ type: 'fail', who: ref, reason: 'block' }, say.immune(ref.name))
        return
      }
      case '-activate': {
        const e = this.effectName(b)
        if (!a.startsWith('p') || !['protect', 'detect', 'kingsshield', 'spikyshield', 'banefulbunker', 'wideguard', 'quickguard', 'matblock', 'substitute'].includes(e.id)) return
        const { ref } = this.ref(a)
        const hit = this.hitOf(ref)
        if (hit && e.id !== 'substitute') hit.blocked = true
        this.push({ type: 'volatile', who: ref, effect: e.id, name: e.name, on: true }, say.effect(e.name, true))
        return
      }
      case 'cant': {
        this.move = null
        const { ref } = this.ref(a)
        this.push({ type: 'fail', who: ref, reason: b }, say.fail(ref.name, b))
        return
      }
      case '-status':
      case '-curestatus': {
        const { ref, mon } = this.ref(a)
        const on = tag === '-status'
        const status = b as Status7
        mon.status = on ? status : ''
        this.push({ type: 'status', who: ref, status, on, cause: this.cause(tags) }, say.status(mon.name, status, on))
        return
      }
      case '-cureteam':
        for (const mon of this.mons.values()) if (mon.side === a.slice(0, 2)) mon.status = ''
        return
      case '-start':
      case '-end':
      case '-singleturn':
      case '-singlemove': {
        const { ref, mon } = this.ref(a)
        if (b === 'typechange') {
          mon.types = c.split('/')
          mon.typeNames = mon.types.map((t) => this.names.type(t))
        }
        const e = this.effectName(b)
        this.push({ type: 'volatile', who: ref, effect: e.id, name: e.name, on: tag !== '-end' }, say.effect(e.name, tag !== '-end'))
        return
      }
      case '-boost':
      case '-unboost':
      case '-setboost': {
        const { ref, spot } = this.ref(a)
        const now = (this.boosts[spot] ??= {})[b as Stat7] ?? 0
        const next = tag === '-setboost' ? Number(c) : Math.max(-6, Math.min(6, now + (tag === '-boost' ? 1 : -1) * Number(c)))
        this.stat(ref, spot, b as Stat7, next)
        return
      }
      case '-clearboost':
      case '-clearpositiveboost':
      case '-clearnegativeboost':
      case '-invertboost': {
        const { ref, spot } = this.ref(a)
        for (const [s, v] of Object.entries(this.boosts[spot] ?? {}) as [Stat7, number][]) {
          if (tag === '-clearpositiveboost' && v < 0) continue
          if (tag === '-clearnegativeboost' && v > 0) continue
          this.stat(ref, spot, s, tag === '-invertboost' ? -v : 0)
        }
        return
      }
      case '-clearallboost':
        for (const [spot, stats] of Object.entries(this.boosts)) {
          for (const s of Object.keys(stats) as Stat7[]) if (this.at[spot]) this.stat(this.ref(`${spot}: ${this.mons.get(this.at[spot])!.slot}`).ref, spot, s, 0)
        }
        return
      case '-copyboost':
      case '-swapboost': {
        const [x, y] = [this.ref(a), this.ref(b)]
        const [bx, by] = [{ ...this.boosts[x.spot] }, { ...this.boosts[y.spot] }]
        const list = (tag === '-swapboost' && c ? c.split(', ') : [...new Set([...Object.keys(bx), ...Object.keys(by)])]) as Stat7[]
        for (const s of list) {
          this.stat(x.ref, x.spot, s, by[s] ?? 0)
          if (tag === '-swapboost') this.stat(y.ref, y.spot, s, bx[s] ?? 0)
        }
        return
      }
      case '-weather': {
        const id = a === 'none' ? '' : dex7.conditions.get(a).id
        const upkeep = tags.includes('[upkeep]') || b === '[upkeep]'
        const name = id && WEATHER7(id)
        this.push({ type: 'weather', weather: id, name, upkeep }, upkeep ? '' : say.weather(name))
        return
      }
      case '-fieldstart':
      case '-fieldend': {
        const e = this.effectName(a)
        const on = tag === '-fieldstart'
        const terrain = e.id.endsWith('terrain')
        this.push(terrain ? { type: 'terrain', terrain: e.id, name: e.name, on } : { type: 'room', effect: e.id, name: e.name, on }, say.effect(e.name, on))
        return
      }
      case '-sidestart':
      case '-sideend': {
        const side = a.slice(0, 2) as Side7
        const e = this.effectName(b)
        const on = tag === '-sidestart'
        this.push({ type: 'side', side, effect: e.id, name: e.name, on }, say.side(e.name, side, on))
        return
      }
      case '-ability': {
        const { ref, mon } = this.ref(a)
        mon.ability = named('ability', b, this.names)
        this.push({ type: 'ability', who: ref, ability: mon.ability }, say.ability(mon.name, mon.ability.name))
        return
      }
      case '-item':
      case '-enditem': {
        const { ref, mon } = this.ref(a)
        const item = named('item', b, this.names)
        const lost = tag === '-enditem'
        mon.item = lost ? null : item
        this.push({ type: 'item', who: ref, item, lost }, say.item(mon.name, item.name, lost))
        return
      }
      case 'detailschange':
      case '-formechange': {
        const { mon } = this.ref(a)
        const species = dex7.species.get(b.split(', ')[0])
        if (species.exists && species.id !== mon.species) this.become(mon, species.id)
        return
      }
      case '-transform': {
        const { mon } = this.ref(a)
        this.become(mon, this.ref(b).mon.species)
        return
      }
      case '-mega':
      case '-primal':
      case '-burst': {
        const { ref, mon } = this.ref(a)
        const change = this.pending[mon.uid]
        if (!change) return
        delete this.pending[mon.uid]
        const kind = tag === '-mega' ? 'mega' : tag === '-primal' ? 'primal' : 'ultra'
        mon.ability = named('ability', Object.values(dex7.species.get(mon.species).abilities)[0] as string, this.names)
        this.push({ type: 'mega', who: ref, kind, from: change.from, to: change.to, item: mon.item, mon: { ...mon } }, say.mega(mon.name, kind))
        return
      }
      case '-zpower': {
        const { ref } = this.ref(a)
        this.zed = true
        this.push({ type: 'zpower', who: ref }, say.zpower(ref.name))
        return
      }
      case 'faint': {
        const { ref, mon } = this.ref(a)
        mon.hp = 0
        mon.status = ''
        this.push({ type: 'faint', who: ref }, say.faint(mon.name))
        return
      }
      case 'win':
        this.push({ type: 'end', winner: a as Side7, reason: 'ko' }, say.end(a, 'ko'))
        return
      case 'tie':
        this.push({ type: 'end', winner: null, reason: 'ko' }, say.end(null, 'ko'))
        return
    }
  }
}

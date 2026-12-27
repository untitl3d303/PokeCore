// Suit le code Thumb d'une commande de script et note ce qu'il lit au curseur du script (voir gen5CommandArgs).
import type { CodeMemory } from './gen5Code'
import { add, holdsTrue, key, num, type V } from './gen5CommandValues'

const CURSOR = 0x20
const VARIABLES = 0x4000 // à partir de ce numéro, une valeur désigne une variable
const MAX_DEPTH = 7
const PRECISE_STEPS = 3000 // au-delà, on recommence sans tenir compte des constantes : moins de chemins
const MAX_STEPS = 60000
const SIDE_STEPS = 400 // fonction qui reçoit un paramètre mais pas le script : juste assez pour voir si c'est une variable
const MAX_CURSOR = 64
const RETURN = 0x0fff_fff0

type Flow = 'next' | 'end' | 'jump' | 'return'
export interface Outcome { cursor: number; flow: Flow; ret: V }
interface State { pc: number; r: V[]; stack: Map<number, V>; cursor: number; flow: Flow; cmp: [V, V] | null }

/** Une instruction « bx lr » à l'adresse de retour commune. */
export class WithReturn {
  constructor(private mem: CodeMemory) {}
  has = (a: number): boolean => a === RETURN || this.mem.has(a)
  u16 = (a: number): number | null => (a === RETURN ? 0x4770 : this.mem.u16(a))
  u32 = (a: number): number | null => this.mem.u32(a)
}

export class CommandReader {
  sizes = new Map<number, number>() // position -> octets
  variables = new Map<number, 'any' | 'var'>()
  refs = new Map<number, { base: number; code: boolean }>()
  calls = new Map<string, [number, number]>()
  problems = new Set<string>()
  saved = false
  private steps = 0
  private limit: number
  private memo = new Map<string, Outcome[]>()
  private readonly max: number
  private seen: number[] = [] // paramètres comparés au premier numéro de variable, dans l'ordre

  constructor(private mem: CodeMemory, private precise: boolean) {
    this.limit = this.max = precise ? PRECISE_STEPS : MAX_STEPS
  }

  private key(v: V): string {
    return (v?.t === 'n' || v?.t === 'sp') && !this.precise ? '-' : key(v)
  }

  private read(at: number, size: number): V {
    if (!this.sizes.has(at)) this.sizes.set(at, size)
    return { t: 'arg', at, size }
  }

  private sum(a: V, b: V): V {
    const v = add(a, b)
    if (v?.t === 'arg' && a?.t === 'arg' && b?.t === 'arg') {
      this.sizes.delete(Math.max(a.at, b.at))
      this.sizes.set(v.at, Math.max(v.size, this.sizes.get(v.at) ?? 0))
    }
    if (v?.t === 'ref' && !this.refs.has(v.at)) this.refs.set(v.at, { base: v.base, code: false })
    return v
  }

  private load(s: State, base: V, off: number, size: number): V {
    const p = add(base, num(off))
    if (p?.t === 'cursor') return this.read(p.off, size)
    if (p?.t === 'vm' && p.off === CURSOR) return { t: 'cursor', off: s.cursor }
    if (p?.t === 'sp') return s.stack.get(p.off) ?? null
    return null
  }

  private store(s: State, base: V, off: number, v: V): void {
    const p = add(base, num(off))
    if (p?.t === 'sp') s.stack.set(p.off, v)
    else if (p?.t === 'vm' && p.off === CURSOR) {
      if (v?.t === 'cursor') s.cursor = v.off
      else if (v?.t === 'n' && v.v === 0) s.flow = 'end'
      else if (v?.t === 'ref') {
        s.flow = 'jump'
        this.refs.get(v.at)!.code = true
      } else s.flow = 'return'
    } else if (v?.t === 'cursor') this.saved = true
  }

  /** Suit une fonction ; rend ses fins possibles (curseur, suite du script, résultat). */
  run(fn: number, args: V[], stack: Map<number, V>, cursor: number, flow: Flow, depth: number): Outcome[] {
    const outer = [...stack].filter(([o]) => o >= 0 && o < 0x40)
    const id = [fn, args.map((v) => this.key(v)).join('/'), outer.map(([o, v]) => o + ':' + this.key(v)).join('/'), cursor, flow].join('|')
    const known = this.memo.get(id)
    if (known) return known
    this.memo.set(id, [{ cursor, flow, ret: null }]) // fonction qui s'appelle elle-même
    const seenBefore = this.seen.length
    const r: V[] = Array(16).fill(null)
    args.forEach((v, i) => (r[i] = v))
    r[13] = { t: 'sp', off: 0 }
    r[14] = { t: 'back' }
    const todo: State[] = [{ pc: fn, r, stack: new Map(outer), cursor, flow, cmp: null }]
    const visited = new Set<string>()
    const fresh = (s: State): boolean => {
      const kept = [...s.stack].map(([o, v]) => o + this.key(v)).filter((t) => !t.endsWith('-')).sort()
      const k = `${s.pc}/${s.cursor}/${s.flow}/${key(s.r[13])}/${s.r.map((v) => this.key(v)).join(';')}/${kept.join(';')}`
      return !visited.has(k) && !!visited.add(k)
    }
    const ends = new Map<string, Outcome>()
    const finish = (s: State): void => {
      const k = `${s.cursor}/${s.flow}`
      const old = ends.get(k)
      const ret = s.r[0]
      if (!old) ends.set(k, { cursor: s.cursor, flow: s.flow, ret })
      else if (key(old.ret) !== key(ret)) old.ret = old.ret?.t === 'arg' ? old.ret : ret?.t === 'arg' ? ret : null
    }
    while (todo.length) {
      const s = todo.pop()!
      for (;;) {
        if (++this.steps > this.limit || s.cursor > MAX_CURSOR) {
          if (this.limit === this.max) this.problems.add('trop long à suivre')
          return [...ends.values()]
        }
        const from = s.pc
        const more = this.step(s, depth)
        if (more === 'end') {
          finish(s)
          break
        }
        if (more === 'stop') break
        if (more) todo.push(...more.filter(fresh))
        // Un embranchement déjà vu dans le même état ne mène à rien de neuf.
        if (s.pc === from + 2 && !more?.length) continue
        const op = this.mem.u16(from)!
        if (op >= 0xf000) continue
        if (!fresh(s)) break
      }
    }
    const out = [...ends.values()]
    // Comparé à 0x4000 pendant cette fonction : valeur ou variable si elle rend le nombre lui-même, sinon variable.
    for (const at of this.seen.slice(seenBefore)) {
      if (out.some((o) => o.ret?.t === 'arg' && o.ret.at === at)) this.variables.set(at, 'any')
      else if (!this.variables.has(at)) this.variables.set(at, 'var')
    }
    this.memo.set(id, out)
    return out
  }

  private call(s: State, target: V, depth: number): State[] | 'stop' | null {
    const args = s.r.slice(0, 4)
    const sp = s.r[13]?.t === 'sp' ? s.r[13].off : 0
    const given = new Map([...s.stack].filter(([o]) => o >= sp).map(([o, v]) => [o - sp, v?.t === 'sp' ? null : v] as [number, V]))
    const useful = [...args, ...[...given].filter(([o]) => o < 0x10).map(([, v]) => v)]
    const after = (st: State, ret: V): State => {
      for (const a of args) if (a?.t === 'sp') for (const o of st.stack.keys()) if (o >= a.off && o < a.off + 16 && st.stack.get(o)?.t !== 'vm') st.stack.set(o, null)
      for (const i of [1, 2, 3, 12, 14]) st.r[i] = null
      st.r[0] = ret
      st.cmp = null
      return st
    }
    const main = useful.some((v, i) => v?.t === 'vm' || (v?.t === 'cursor' && i === 0))
    const follow = main || args.some((v) => v?.t === 'arg' && !this.variables.has(v.at))
    if (target?.t !== 'n') {
      if (args.some((v) => v?.t === 'vm')) this.problems.add('fonction inconnue appelée')
      after(s, null)
      return null
    }
    const fn = target.v & ~1
    if (args[0]?.t === 'n') this.calls.set(`${fn}/${args[0].v}`, [fn, args[0].v])
    if (!follow || !(target.v & 1) || !this.mem.has(fn) || depth >= MAX_DEPTH) {
      if (args.some((v) => v?.t === 'vm')) this.problems.add(`fonction non suivie ${fn.toString(16)}`)
      after(s, null)
      return null
    }
    const before = this.limit
    const from = this.steps
    if (!main) this.limit = Math.min(before, from + SIDE_STEPS)
    const outs = this.run(fn, args.map((v) => (v?.t === 'sp' ? null : v)), given, s.cursor, s.flow, depth + 1)
    const cut = !main && this.steps > this.limit
    this.limit = before
    if (!main && before === this.max) this.steps = from
    if (cut || (!main && !outs.length)) {
      after(s, null)
      return null
    }
    const states = outs.map((o) => after({ ...s, r: [...s.r], stack: new Map(s.stack), cursor: o.cursor, flow: o.flow }, o.ret))
    if (!states.length) return 'stop' // elle ne revient jamais
    Object.assign(s, states[0])
    return states.slice(1)
  }

  /** Une instruction. « stop » : chemin abandonné ; sinon les états supplémentaires à suivre. */
  private step(s: State, depth: number): State[] | 'end' | 'stop' | null {
    const op = this.mem.u16(s.pc)
    if (op === null) {
      this.problems.add('sortie du code')
      return 'stop'
    }
    const r = s.r
    const here = s.pc
    s.pc += 2
    const [a, b, c] = [op & 7, (op >> 3) & 7, (op >> 6) & 7]
    const imm5 = (op >> 6) & 31
    const d8 = (op >> 8) & 7
    const imm8 = op & 255
    const jump = (to: V): State[] | 'end' | 'stop' | null => {
      if (to?.t === 'back') return 'end'
      const more = this.call(s, to, depth) // saut en fin de fonction
      if (more === 'stop') return 'stop'
      const all = [s, ...(more ?? [])]
      return all.length === 1 ? 'end' : this.tail(all)
    }
    const compare = (x: V, y: V): void => {
      s.cmp = [x, y]
      if (x?.t === 'arg' && y?.t === 'n' && y.v === VARIABLES) this.seen.push(x.at)
    }
    switch (op >> 12) {
      case 0:
      case 1:
        if ((op & 0x1800) === 0x1800) {
          const y = op & 0x400 ? num(c) : r[c]
          if (op & 0x200) {
            if (op & 0x400 || y) s.cmp = [r[b], y]
            r[a] = y?.t === 'n' ? add(r[b], num(-y.v)) : null
          } else {
            r[a] = y?.t === 'n' && y.v === 0 ? r[b] : this.sum(r[b], y)
            s.cmp = [r[a], num(0)]
          }
        } else {
          const x = r[b]
          const kind = (op >> 11) & 3
          // Un décalage ne fait que ranger les octets d'un paramètre : il reste le même.
          r[a] = x?.t === 'arg' || imm5 === 0 ? x : x?.t === 'n' ? num(kind === 0 ? x.v << imm5 : kind === 1 ? x.v >>> imm5 : (x.v | 0) >> imm5) : null
          s.cmp = [r[a], num(0)]
        }
        return null
      case 2:
        if (op & 0x800) compare(r[d8], num(imm8))
        else s.cmp = [(r[d8] = num(imm8)), num(0)]
        return null
      case 3:
        r[d8] = add(r[d8], num(op & 0x800 ? -imm8 : imm8))
        s.cmp = [r[d8], num(0)]
        return null
      case 4: {
        if (op & 0x800) {
          const v = this.mem.u32(((here + 4) & ~3) + imm8 * 4)
          r[d8] = v === null ? null : num(v)
          return null
        }
        const hs = (op >> 3) & 15
        const hd = a | ((op >> 4) & 8)
        if (op & 0x400) {
          const kind = (op >> 8) & 3
          if (kind === 0) {
            if (hd === 15) return this.table(s, here)
            r[hd] = hs === 15 ? null : this.sum(r[hd], r[hs])
          } else if (kind === 1) compare(r[hd], r[hs])
          else if (kind === 2) r[hd] = hs === 15 ? num(here + 4) : r[hs]
          else if (op & 0x80) return this.call(s, r[hs], depth)
          else return jump(r[hs])
          return null
        }
        const alu = (op >> 6) & 15
        const [x, y] = [r[a], r[b]]
        if (alu === 10) compare(x, y)
        else if (alu === 8 || alu === 11) s.cmp = null
        else {
          if (alu === 12) r[a] = x?.t === 'arg' && !y ? null : add(x, y)?.t === 'arg' ? this.sum(x, y) : null
          else if ((alu === 2 || alu === 3) && x?.t === 'arg') r[a] = x
          else r[a] = null
          s.cmp = [r[a], num(0)]
        }
        return null
      }
      case 5: {
        const kind = (op >> 9) & 7
        const p = r[c]?.t === 'n' ? add(r[b], r[c]) : r[b]?.t === 'n' ? add(r[c], r[b]) : null
        if (kind <= 2) this.store(s, p, 0, r[a])
        else r[a] = this.load(s, p, 0, [1, 4, 2, 1, 2][kind - 3])
        return null
      }
      case 6:
      case 7:
      case 8: {
        const size = op >> 12 === 6 ? 4 : op >> 12 === 7 ? 1 : 2
        if (op & 0x800) r[a] = this.load(s, r[b], imm5 * size, size)
        else this.store(s, r[b], imm5 * size, size === 4 || r[b]?.t === 'sp' ? r[a] : r[a]?.t === 'cursor' ? null : r[a])
        return null
      }
      case 9:
        if (op & 0x800) r[d8] = this.load(s, r[13], imm8 * 4, 4)
        else this.store(s, r[13], imm8 * 4, r[d8])
        return null
      case 10:
        r[d8] = op & 0x800 ? add(r[13], num(imm8 * 4)) : num(((here + 4) & ~3) + imm8 * 4)
        return null
      case 11: {
        if ((op & 0xff00) === 0xb000) r[13] = add(r[13], num((op & 0x80 ? -1 : 1) * (op & 0x7f) * 4))
        else if ((op & 0xf600) === 0xb400) {
          const list = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => op & (1 << i))
          const pop = (op & 0x800) !== 0
          if (op & 0x100) list.push(pop ? 15 : 14)
          if (!pop) r[13] = add(r[13], num(-4 * list.length))
          let back = false
          list.forEach((i, n) => {
            if (!pop) this.store(s, r[13], n * 4, r[i])
            else if (i === 15) back = true
            else r[i] = this.load(s, r[13], n * 4, 4)
          })
          if (pop) r[13] = add(r[13], num(4 * list.length))
          if (back) return 'end'
        }
        return null
      }
      case 12: {
        const list = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => op & (1 << i))
        const base = r[d8]
        list.forEach((i, n) => {
          if (op & 0x800) r[i] = this.load(s, base, n * 4, 4)
          else this.store(s, base, n * 4, r[i])
        })
        if (!(op & 0x800) || !list.includes(d8)) r[d8] = add(base, num(4 * list.length))
        return null
      }
      case 13: {
        const cond = d8 | ((op >> 8) & 8)
        if (cond >= 14) return 'stop'
        const to = here + 4 + ((imm8 << 24) >> 23)
        const [x, y] = s.cmp ?? [null, null]
        const sure = this.precise && x?.t === 'n' && y?.t === 'n' ? holdsTrue(cond, x.v, y.v) : null
        if (sure === true) s.pc = to
        if (sure !== null) return null
        return [{ ...s, pc: to, r: [...r], stack: new Map(s.stack) }]
      }
      case 14:
        if (op & 0x800) return 'stop'
        s.pc = here + 4 + ((op << 21) >> 20)
        return null
      default: {
        const low = this.mem.u16(s.pc)
        if (low === null || op & 0x800) return 'stop'
        s.pc += 2
        const to = here + 4 + ((op << 21) >> 9) + ((low & 0x7ff) << 1)
        return this.call(s, num(low & 0x1000 ? to | 1 : to & ~3), depth) // sans le bit 0 : code ARM, pas suivi
      }
    }
  }

  // Fin de fonction par saut, avec plusieurs suites : chacune rend la main ici.
  private tail(all: State[]): State[] {
    all.forEach((st) => {
      st.pc = RETURN
      st.r[14] = { t: 'back' }
    })
    return all.slice(1)
  }

  // Choix entre plusieurs cas : une table de distances suit l'instruction, jusqu'au premier cas.
  private table(s: State, here: number): State[] | 'stop' {
    const targets = new Set<number>()
    let first = Infinity
    for (let o = here + 2; o < first; o += 2) {
      const d = this.mem.u16(o)
      if (d === null || targets.size > 200) return 'stop'
      const to = here + 4 + ((d << 16) >> 16)
      if (to <= o) return 'stop'
      targets.add(to)
      first = Math.min(first, to)
    }
    const [one, ...others] = [...targets]
    s.pc = one
    return others.map((pc) => ({ ...s, pc, r: [...s.r], stack: new Map(s.stack) }))
  }
}

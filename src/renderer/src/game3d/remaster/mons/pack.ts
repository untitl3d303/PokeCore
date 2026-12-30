// Un arbre d'objets et de tableaux binaires en un seul bloc d'octets, et retour au bit près. Les objets cités
// deux fois le restent ; les ensembles, les tables et les nombres hors JSON aussi.
const TYPES = { Float32Array, Float64Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array }
type Name = keyof typeof TYPES
/** marque d'une valeur que JSON ne sait pas écrire (aucune clé du jeu ne commence ainsi) */
const HOLE = '$hole'

export function pack(value: unknown): Uint8Array {
  const chunks: [number, Uint8Array][] = []
  const seen = new Map<object, number>()
  let size = 0
  const walk = (v: unknown): unknown => {
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { [HOLE]: 'n', v: Object.is(v, -0) ? '-0' : String(v) }
    if (v === undefined) return { [HOLE]: 'u' }
    if (!v || typeof v !== 'object') return v
    const known = seen.get(v)
    if (known !== undefined) return { [HOLE]: 'r', v: known }
    seen.set(v, seen.size)
    if (ArrayBuffer.isView(v)) {
      const name = v.constructor.name === 'Buffer' ? 'Uint8Array' : v.constructor.name
      if (!(name in TYPES)) throw new Error('tableau inconnu : ' + name)
      const at = size
      chunks.push([at, new Uint8Array(v.buffer, v.byteOffset, v.byteLength)])
      size += Math.ceil(v.byteLength / 8) * 8
      return { [HOLE]: name, o: at, n: v.byteLength }
    }
    if (Array.isArray(v)) return v.map(walk)
    if (v instanceof Set) return { [HOLE]: 's', v: [...v].map(walk) }
    if (v instanceof Map) return { [HOLE]: 'm', v: [...v].map(([k, x]) => [walk(k), walk(x)]) }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
  }
  const head = new TextEncoder().encode(JSON.stringify(walk(value)))
  const start = Math.ceil((4 + head.length) / 8) * 8
  const out = new Uint8Array(start + size)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  for (const [at, bytes] of chunks) out.set(bytes, start + at)
  return out
}

/** chaque tableau reçoit sa propre mémoire (rangée dans `buffers`, pour la transférer) ; erreur si le bloc est abîmé */
export function unpack<T>(bytes: Uint8Array, buffers: ArrayBuffer[] = []): T {
  const length = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true)
  const tree = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)))
  const start = Math.ceil((4 + length) / 8) * 8
  const seen: unknown[] = []
  const walk = (v: any): any => {
    if (!v || typeof v !== 'object') return v
    if (Array.isArray(v)) {
      const list: unknown[] = []
      seen.push(list)
      for (const x of v) list.push(walk(x))
      return list
    }
    const kind = v[HOLE] as string | undefined
    if (kind === undefined) {
      const out: Record<string, unknown> = {}
      seen.push(out)
      for (const k of Object.keys(v)) out[k] = walk(v[k])
      return out
    }
    if (kind === 'n') return Number(v.v)
    if (kind === 'u') return undefined
    if (kind === 'r') return seen[v.v]
    if (kind === 's') {
      const set = new Set<unknown>()
      seen.push(set)
      for (const x of v.v) set.add(walk(x))
      return set
    }
    if (kind === 'm') {
      const map = new Map<unknown, unknown>()
      seen.push(map)
      for (const [k, x] of v.v) map.set(walk(k), walk(x))
      return map
    }
    const Type = TYPES[kind as Name]
    if (!Type || start + v.o + v.n > bytes.byteLength) throw new Error('bloc abîmé')
    const own = bytes.slice(start + v.o, start + v.o + v.n).buffer as ArrayBuffer
    buffers.push(own)
    const array = new Type(own)
    seen.push(array)
    return array
  }
  return walk(tree) as T
}

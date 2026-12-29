// Avant l'envoi à l'écran : chaque tableau binaire ne garde que ses octets. Les lecteurs rendent des vues sur de
// gros fichiers décompressés, et le passage d'un processus à l'autre recopie le tampon entier de chaque vue
// (mesuré : des centaines de Mo pour quelques Mo utiles par attaque).

export function compact<T>(value: T): T {
  const done = new Map<object, unknown>()
  const walk = (o: unknown): unknown => {
    if (!o || typeof o !== 'object') return o
    const known = done.get(o)
    if (known !== undefined) return known
    if (ArrayBuffer.isView(o)) {
      if (o.byteLength === o.buffer.byteLength) return o
      const bytes = new Uint8Array(o.byteLength)
      bytes.set(new Uint8Array(o.buffer, o.byteOffset, o.byteLength))
      // un Buffer de Node arrive de l'autre côté comme un Uint8Array
      const Type = (o instanceof Uint8Array ? Uint8Array : o.constructor) as new (b: ArrayBuffer) => unknown
      const copy = new Type(bytes.buffer)
      done.set(o, copy)
      return copy
    }
    if (o instanceof ArrayBuffer) return o
    if (Array.isArray(o)) {
      const list: unknown[] = []
      done.set(o, list)
      for (const v of o) list.push(walk(v))
      return list
    }
    if (o instanceof Map) return new Map([...o].map(([k, v]) => [k, walk(v)]))
    if (o instanceof Set) return o
    const out: Record<string, unknown> = {}
    done.set(o, out)
    for (const [k, v] of Object.entries(o)) out[k] = walk(v)
    return out
  }
  return walk(value) as T
}

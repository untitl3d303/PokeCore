// Petit cache « les plus anciens partent » : lire une entrée la remet en dernier.
export class LruCache<K, V> {
  private map = new Map<K, V>()
  constructor(private readonly max: number) {}

  get(key: K): V | undefined {
    const v = this.map.get(key)
    if (v === undefined) return undefined
    this.map.delete(key)
    this.map.set(key, v)
    return v
  }

  set(key: K, value: V): void {
    this.map.delete(key)
    this.map.set(key, value)
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as K)
  }

  delete(key: K): void {
    this.map.delete(key)
  }

  clear(): void {
    this.map.clear()
  }

  get size(): number {
    return this.map.size
  }
}

// Donne la valeur en cache, sinon la fabrique une seule fois (deux demandes en même temps partagent la même promesse).
export function cached<K, V>(cache: LruCache<K, Promise<V>>, key: K, make: () => Promise<V>): Promise<V> {
  const hit = cache.get(key)
  if (hit) return hit
  const p = make()
  cache.set(key, p)
  p.catch(() => cache.delete(key)) // un échec n'est pas gardé : on réessaiera
  return p
}

// Relais par le serveur PeerJS : il coupe la prise au-delà de ~16 Ko. Un gros message part en morceaux
// (base64 : taille connue, accents compris), recollés à l'arrivée.
export interface RelayPart {
  part: number
  of: number
  key: string // même clé pour tous les morceaux d'un message
  data: string
}

export const PART_CHARS = 12000 // base64 : 1 caractère = 1 octet
export const MAX_PARTS = 24 // ~215 Ko : au-delà, refusé
const MAX_OPEN = 6 // messages incomplets gardés par joueur
const OPEN_MS = 30000

const toBase64 = (s: string): string => {
  let bin = ''
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b)
  return btoa(bin)
}
const fromBase64 = (s: string): string => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))

// null : trop gros même en morceaux.
export function splitRelay(msg: unknown, key: string): RelayPart[] | null {
  const all = toBase64(JSON.stringify(msg))
  const of = Math.ceil(all.length / PART_CHARS)
  if (of > MAX_PARTS) return null
  return Array.from({ length: of }, (_, part) => ({ part, of, key, data: all.slice(part * PART_CHARS, (part + 1) * PART_CHARS) }))
}

export function asPart(raw: unknown): RelayPart | null {
  const p = raw as RelayPart | null
  if (!p || typeof p !== 'object' || typeof p.key !== 'string' || p.key.length > 40 || typeof p.data !== 'string' || p.data.length > PART_CHARS) return null
  return Number.isInteger(p.of) && p.of > 0 && p.of <= MAX_PARTS && Number.isInteger(p.part) && p.part >= 0 && p.part < p.of ? p : null
}

export class PartJoiner {
  private open = new Map<string, Map<string, { at: number; of: number; got: Map<number, string> }>>()

  // Message complet (JSON lu), ou null tant qu'il manque un morceau.
  take(from: string, p: RelayPart, now = Date.now()): unknown {
    const mine = this.open.get(from) ?? new Map<string, { at: number; of: number; got: Map<number, string> }>()
    this.open.set(from, mine)
    for (const [k, m] of mine) if (now - m.at > OPEN_MS) mine.delete(k)
    const cur = mine.get(p.key) ?? { at: now, of: p.of, got: new Map<number, string>() }
    if (cur.of !== p.of) return null
    cur.got.set(p.part, p.data)
    if (cur.got.size < cur.of) {
      mine.set(p.key, cur)
      while (mine.size > MAX_OPEN) mine.delete(mine.keys().next().value as string) // le plus ancien
      return null
    }
    mine.delete(p.key)
    try {
      return JSON.parse(fromBase64(Array.from({ length: cur.of }, (_, i) => cur.got.get(i) ?? '').join('')))
    } catch {
      return null
    }
  }
}

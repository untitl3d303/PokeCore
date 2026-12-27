// Comptoir d'accessoires de Platine : 22 trocs (accessoire, baie, quantité), et les textes utiles aux scripts.
import { blzDecompress } from '../ndsIcons'
import type { NdsRom } from '../ndsRom'

export interface AccessoryTrade { id: number; berry: number; count: number } // berry : 0 = première baie

const TRADES = 22

export function findShopIn(a: Buffer): AccessoryTrade[] | null {
  for (let o = 0; o + TRADES * 12 <= a.length; o += 4) {
    const out: AccessoryTrade[] = []
    for (let i = 0, last = -1; i < TRADES; i++) {
      const id = a.readUInt32LE(o + i * 12)
      const berry = a.readUInt32LE(o + i * 12 + 4)
      const count = a.readUInt32LE(o + i * 12 + 8)
      if (id <= last || id >= 100 || berry >= 64 || ![1, 10, 50, 100].includes(count)) break
      out.push({ id, berry, count })
      last = id
    }
    if (out.length === TRADES) return out
  }
  return null
}

const cache = new WeakMap<NdsRom, AccessoryTrade[]>()

export function findContestShop(rom: NdsRom): AccessoryTrade[] {
  let shop = cache.get(rom)
  if (shop) return shop
  const h = rom.read(0, 0x200)
  const count = h.readUInt32LE(0x54) / 32
  const table = rom.read(h.readUInt32LE(0x50), count * 32)
  for (let id = 0; id < count && !shop; id++) {
    const at = rom.read(h.readUInt32LE(0x48) + table.readUInt32LE(id * 32 + 24) * 8, 8)
    const b = rom.read(at.readUInt32LE(0), at.readUInt32LE(4) - at.readUInt32LE(0))
    shop = findShopIn(table.readUInt32LE(id * 32 + 28) >>> 24 & 1 ? blzDecompress(b) : b) ?? undefined
  }
  cache.set(rom, (shop ??= []))
  return shop
}

const plain = (s: string): string => s.replace(/\{[^}]*\}/g, '')

/** Banques des noms d'accessoires (suivis des mêmes en couleur) et des fonds (deux plus loin) ; -1 si absentes. */
export function findFashionBanks(banks: string[][]): { accessories: number; backdrops: number } {
  const acc = banks.findIndex((t, i) => t.length === 100 && new Set(t).size === 100 && banks[i + 1]?.length === 100 && banks[i + 1].every((s, k) => plain(s).endsWith(t[k]))) // l'anglais ajoute l'article
  return { accessories: acc, backdrops: acc >= 0 && banks[acc + 2]?.length === 18 ? acc + 2 : -1 }
}

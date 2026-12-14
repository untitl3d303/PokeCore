import { readFile } from 'fs/promises'
import type { PartSheet } from '@shared/avatarRom'
import { createReader } from './gbaMaps'
import { extractIndexedSprites } from './gbaSprites'
import { activeRomPath } from './romStore'

// Planches de marche 16x32 de la ROM du joueur (couleurs indexées) pour composer son personnage.
// Lues à la demande et gardées en mémoire : rien n'est écrit ni envoyé.
let memo: { path: string; parts: Record<number, PartSheet> } | null = null

export async function getAvatarParts(): Promise<Record<number, PartSheet> | null> {
  const p = await activeRomPath()
  if (!p) return null
  if (memo?.path === p) return memo.parts
  try {
    const parts: Record<number, PartSheet> = {}
    for (const s of extractIndexedSprites(createReader(await readFile(p)))) {
      if (s.width === 16 && s.height === 32 && s.frames >= 9) parts[s.id] = { width: s.width, height: s.height, frames: s.frames, pixels: s.pixels, pal: s.pal }
    }
    memo = { path: p, parts }
    return parts
  } catch {
    return null
  }
}

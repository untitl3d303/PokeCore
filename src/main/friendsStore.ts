import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { playerDir } from './twin/playerDir'
import { isValidUsername, normalizeUsername, type FriendEntry } from '../shared/coop/netProtocol'

// Liste d'amis persistante (friends.json dans userData). Seuls des noms d'utilisateur y sont écrits.
const STATUSES = new Set(['friend', 'pending-out', 'pending-in'])

function file(): string {
  return join(playerDir(), 'friends.json')
}

export function cleanFriends(raw: unknown): FriendEntry[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: FriendEntry[] = []
  for (const e of raw as Partial<FriendEntry>[]) {
    const name = normalizeUsername(e?.name ?? '')
    if (!isValidUsername(name) || seen.has(name) || !STATUSES.has(String(e?.status))) continue
    seen.add(name)
    out.push({ name, status: e.status as FriendEntry['status'] })
  }
  return out
}

export function getFriends(): FriendEntry[] {
  try {
    return cleanFriends(JSON.parse(readFileSync(file(), 'utf-8')))
  } catch {
    return []
  }
}

export function setFriends(list: unknown): FriendEntry[] {
  const clean = cleanFriends(list)
  mkdirSync(playerDir(), { recursive: true })
  writeFileSync(file(), JSON.stringify(clean, null, 2), 'utf-8')
  return clean
}

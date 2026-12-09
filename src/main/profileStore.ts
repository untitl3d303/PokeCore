import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { lookOrDefault } from '@shared/avatar'
import { cleanNameColor } from '@shared/coop/nameColor'
import { cleanTurnUrl, type BrokerConfig } from '@shared/coop/netProtocol'

// Profil du joueur (choisi dans le lanceur, avant l'import de la ROM).
export interface Profile {
  trainerName: string
  username: string // nom d'utilisateur réseau ('' = pas encore choisi)
  broker: BrokerConfig // courtier PeerJS (host '' = serveur public) + relais TURN optionnel
  look: number[] // apparence du personnage (voir shared/avatar.ts)
  nameColor: number // couleur du pseudo en coop (-1 = au hasard, 0-7 = shared/coop/nameColor.ts)
}

const DEFAULT_NAME = 'Red'
let cached: Profile | null = null

function file(): string {
  return join(app.getPath('userData'), 'profile.json')
}

export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f{}]/g, '').trim().slice(0, 10)
}

export function getProfile(): Profile {
  if (cached) return cached
  try {
    const p = JSON.parse(readFileSync(file(), 'utf-8')) as Partial<Profile>
    cached = { trainerName: cleanName(p.trainerName ?? '') || DEFAULT_NAME, username: cleanUsername(p.username), broker: cleanBroker(p.broker), look: lookOrDefault(p.look), nameColor: cleanNameColor(p.nameColor) }
  } catch {
    cached = { trainerName: DEFAULT_NAME, username: '', broker: cleanBroker(undefined), look: lookOrDefault(null), nameColor: -1 }
  }
  return cached
}

export function cleanUsername(raw: unknown): string {
  const n = String(raw ?? '').trim().toLowerCase()
  return /^[a-z0-9_-]{3,16}$/.test(n) ? n : ''
}

export function cleanBroker(b: Partial<Profile['broker']> | undefined): Profile['broker'] {
  const port = Number(b?.port)
  const path = String(b?.path ?? '/').trim()
  return {
    host: String(b?.host ?? '').trim().slice(0, 253),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 443,
    path: path.startsWith('/') ? path.slice(0, 100) : '/',
    turnUrl: cleanTurnUrl(b?.turnUrl),
    turnUser: String(b?.turnUser ?? '').trim().slice(0, 200),
    turnPass: String(b?.turnPass ?? '').trim().slice(0, 200)
  }
}

// Met à jour seulement les champs donnés : le reste du profil est conservé.
export function setProfile(p: Partial<Profile>): Profile {
  const cur = getProfile()
  cached = {
    trainerName: p.trainerName === undefined ? cur.trainerName : cleanName(p.trainerName) || DEFAULT_NAME,
    // le nom en ligne est créé une seule fois (premier lancement) et ne change plus
    username: p.username === undefined || cur.username !== '' ? cur.username : cleanUsername(p.username),
    broker: p.broker === undefined ? cur.broker : cleanBroker(p.broker),
    look: p.look === undefined ? cur.look : lookOrDefault(p.look),
    nameColor: p.nameColor === undefined ? cur.nameColor : cleanNameColor(p.nameColor)
  }
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf-8')
  return cached
}

import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { playerDir } from './twin/playerDir'
import { cleanSkins, type Skins } from '@shared/skin/skins'
import { cleanNameColor } from '@shared/coop/nameColor'
import { cleanTurnUrl, type BrokerConfig } from '@shared/coop/netProtocol'

// Profil du joueur (choisi dans le lanceur, avant l'import de la ROM).
export interface Profile {
  trainerName: string
  username: string // nom d'utilisateur réseau ('' = pas encore choisi)
  broker: BrokerConfig // courtier PeerJS (host '' = serveur public) + relais TURN optionnel
  skins: Skins | null // un skin par jeu (shared/skin/skins.ts), null = aucun créé
  nameColor: number // couleur du pseudo en coop (-1 = au hasard, 0-7 = shared/coop/nameColor.ts)
}

const DEFAULT_NAME = 'Red'
let cached: Profile | null = null

function file(): string {
  return join(playerDir(), 'profile.json')
}

export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f{}]/g, '').trim().slice(0, 10)
}

// Profil lu d'un fichier (joueur principal ou invité) ou reçu d'une page : seules des valeurs sûres ressortent.
export function cleanProfile(p: Partial<Profile> & { look?: unknown }): Profile {
  return { trainerName: cleanName(p.trainerName ?? '') || DEFAULT_NAME, username: cleanUsername(p.username), broker: cleanBroker(p.broker), skins: cleanSkins(p.skins, p.look), nameColor: cleanNameColor(p.nameColor) }
}

export function getProfile(): Profile {
  if (cached) return cached
  try {
    cached = cleanProfile(JSON.parse(readFileSync(file(), 'utf-8')))
  } catch {
    cached = { trainerName: DEFAULT_NAME, username: '', broker: cleanBroker(undefined), skins: null, nameColor: -1 }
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
// rename = nom retrouvé avec son code, ou remplacé parce qu'un autre joueur l'avait déjà réservé.
export function setProfile(p: Partial<Profile> & { rename?: boolean }): Profile {
  const cur = getProfile()
  cached = {
    trainerName: p.trainerName === undefined ? cur.trainerName : cleanName(p.trainerName) || DEFAULT_NAME,
    // le nom en ligne est créé une seule fois (premier lancement) et ne change plus
    username: p.username === undefined || (cur.username !== '' && !p.rename) ? cur.username : cleanUsername(p.username) || cur.username,
    broker: p.broker === undefined ? cur.broker : cleanBroker(p.broker),
    skins: p.skins === undefined ? cur.skins : cleanSkins(p.skins),
    nameColor: p.nameColor === undefined ? cur.nameColor : cleanNameColor(p.nameColor)
  }
  mkdirSync(playerDir(), { recursive: true })
  writeFileSync(file(), JSON.stringify(cached, null, 2), 'utf-8')
  return cached
}

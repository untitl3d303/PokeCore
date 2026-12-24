// Sauvegardes multi : une partie jouée à plusieurs. Chaque joueur garde sa propre sauvegarde (histoire individuelle) ;
// l'entrée « multi » retient qui a participé, pour qu'on ne relance pas sans tout le monde.
import { isValidUsername, normalizeUsername } from './netProtocol'
import { DEFAULT_SETTINGS, type LobbySettings } from './lobby'
import { cleanRulesPatch } from '../rules'
import { isDsRegion, type Region } from '../game'

export interface MultiSave {
  id: string // identifiant du groupe, le même chez tous les joueurs
  slotId: string // emplacement de sauvegarde local de ce joueur
  hostName: string // hôte du groupe (nom en ligne)
  players: string[] // tous les participants (hôte compris) une fois la partie lancée une première fois
  banned: string[] // exclus par l'hôte : ne peuvent plus rejoindre
  started: boolean // lancée au moins une fois : la liste des joueurs est alors figée
  kicked: boolean // moi, j'ai été exclu de cette sauvegarde
  createdAt: string
  lastPlayedAt: string | null
  region?: Region // région jouée par le groupe (absente = Kanto)
  settings?: LobbySettings // règles de la partie, reprises à chaque relance (et pour ceux qui rejoignent)
}

const uniq = (l: string[]): string[] => [...new Set(l.map(normalizeUsername).filter(isValidUsername))]

export function cleanMulti(raw: unknown): MultiSave[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: MultiSave[] = []
  for (const e of raw as Partial<MultiSave>[]) {
    const id = String(e?.id ?? '')
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push({
      id,
      slotId: String(e.slotId ?? ''),
      hostName: normalizeUsername(e.hostName ?? ''),
      players: uniq(Array.isArray(e.players) ? e.players : []),
      banned: uniq(Array.isArray(e.banned) ? e.banned : []),
      started: !!e.started,
      kicked: !!e.kicked,
      createdAt: String(e.createdAt ?? new Date(0).toISOString()),
      lastPlayedAt: e.lastPlayedAt ? String(e.lastPlayedAt) : null,
      ...(e.region === 'hoenn' || isDsRegion(e.region) ? { region: e.region } : {}),
      ...(e.settings && typeof e.settings === 'object' ? { settings: { ...DEFAULT_SETTINGS, ...cleanRulesPatch(e.settings) } } : {})
    })
  }
  return out
}

export function newMulti(id: string, slotId: string, hostName: string, now = new Date(), region: Region = 'kanto'): MultiSave {
  const h = normalizeUsername(hostName)
  return { id, slotId, hostName: h, players: [h], banned: [], started: false, kicked: false, createdAt: now.toISOString(), lastPlayedAt: null, ...(region !== 'kanto' ? { region } : {}) }
}

// L'hôte lance : la liste des joueurs est figée.
export function markStarted(m: MultiSave, players: string[], now = new Date()): MultiSave {
  return { ...m, started: true, players: m.started ? m.players : uniq(players), lastPlayedAt: now.toISOString() }
}

// Exclusion : le joueur quitte la liste et ne peut plus revenir.
export function banPlayer(m: MultiSave, name: string): MultiSave {
  const n = normalizeUsername(name)
  if (n === m.hostName) return m
  return { ...m, players: m.players.filter((p) => p !== n), banned: uniq([...m.banned, n]) }
}

// Une sauvegarde ne rejoint qu'une partie de sa région : les cartes, les badges et l'histoire sont ceux d'un autre jeu.
export const sameRegion = (a: Region | undefined, b: Region | undefined): boolean => (a ?? 'kanto') === (b ?? 'kanto')

// Salons ouverts mais jamais lancés : rien n'a été joué, on ne les garde pas (la partie choisie pour rejoindre redevient libre).
export const onlyStarted = (l: MultiSave[]): MultiSave[] => l.filter((m) => m.started)

export const isHost = (m: MultiSave, me: string): boolean => m.hostName === normalizeUsername(me)

// Joueurs attendus au salon pour relancer (vide tant que la partie n'a jamais été lancée).
export const requiredPlayers = (m: MultiSave): string[] => (m.started ? m.players : [])

// Arrivé en cours de partie : il fait désormais partie de la sauvegarde.
export function addPlayer(m: MultiSave, name: string): MultiSave {
  return { ...m, players: uniq([...m.players, name]) }
}

// L'hôte est parti en pleine partie : un autre a pris la main.
export function setHost(m: MultiSave, name: string): MultiSave {
  const h = normalizeUsername(name)
  return isValidUsername(h) ? { ...m, hostName: h, players: uniq([...m.players, h]) } : m
}

// Vie privée : ce que le jeu contacte tout seul au lancement (les deux sont activés par défaut, coupables dans Réglages > Réseau).
// updates = demander à GitHub s'il existe une nouvelle version ; autoNet = se connecter au serveur de rencontre PeerJS.
const KEY = 'pokecore.privacy'

export interface PrivacyPrefs {
  updates: boolean
  autoNet: boolean
}

export function loadPrivacy(): PrivacyPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<PrivacyPrefs> | null
    return { updates: raw?.updates !== false, autoNet: raw?.autoNet !== false }
  } catch {
    return { updates: true, autoNet: true }
  }
}

export function savePrivacy(p: PrivacyPrefs): void {
  localStorage.setItem(KEY, JSON.stringify(p))
}

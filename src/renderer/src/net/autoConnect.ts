import { connectNetwork, getSnapshot } from './session'

export function randomName(): string {
  return 'joueur' + Math.random().toString(36).slice(2, 7)
}

// Connexion en ligne transparente : nom créé tout seul au premier lancement (puis figé), nouvel essai régulier si pas de réseau.
export function startAutoNetwork(retryMs = 15000): () => void {
  let alive = true
  let busy = false
  let takenAt = 0 // nom refusé par notre serveur : il ne se libère pas tout seul, on ne redemande que toutes les 5 minutes
  const attempt = async (): Promise<void> => {
    const st = getSnapshot().status
    if (!alive || busy || st === 'online' || st === 'connecting' || st === 'reconnecting') return
    if (st === 'name-taken' && Date.now() - takenAt < 300000) return
    busy = true
    try {
      const { username: saved, broker } = await window.api.getProfile()
      let name = saved
      for (let i = 0; i < 6 && alive; i++) {
        if (!name) name = randomName()
        const res = await connectNetwork(name)
        if (res === 'online') {
          if (!saved) await window.api.setProfile({ username: name })
          return
        }
        if (res === 'name-taken' && !saved) {
          name = ''
          continue
        }
        if (res === 'name-taken' && !broker.host) takenAt = Date.now()
        return
      }
    } finally {
      busy = false
    }
  }
  void attempt()
  const t = setInterval(() => void attempt(), retryMs)
  // Internet revenu : on n'attend pas le prochain tour.
  const onBack = (): void => void attempt()
  window.addEventListener('online', onBack)
  return () => {
    alive = false
    clearInterval(t)
    window.removeEventListener('online', onBack)
  }
}

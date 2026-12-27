// Ce que deux parties ouvertes en même temps ne doivent pas faire ensemble : ouvrir la même sauvegarde, écrire le même fichier.
// Le registre vit dans l'application (partie 1) ; le moteur de la partie 2 l'interroge par le tuyau. Une seule partie : rien ne bloque.

export class Registry {
  private saves = new Map<string, string>() // joueur -> sauvegarde ouverte
  private locks = new Map<string, { owner: string; queue: { owner: string; go: () => void }[] }>()

  // Vrai = la sauvegarde est à ce joueur (il rend celle d'avant). Faux = l'autre partie l'a ouverte.
  claim(owner: string, save: string): boolean {
    if (this.taken(owner, save)) return false
    this.saves.set(owner, save)
    return true
  }

  release(owner: string): void {
    this.saves.delete(owner)
  }

  taken(owner: string, save: string): boolean {
    for (const [o, s] of this.saves) if (o !== owner && s === save) return true
    return false
  }

  lock(owner: string, name: string): Promise<void> {
    const cur = this.locks.get(name)
    if (!cur) {
      this.locks.set(name, { owner, queue: [] })
      return Promise.resolve()
    }
    return new Promise((go) => cur.queue.push({ owner, go }))
  }

  unlock(owner: string, name: string): void {
    const cur = this.locks.get(name)
    if (!cur || cur.owner !== owner) return
    const next = cur.queue.shift()
    if (!next) this.locks.delete(name)
    else {
      cur.owner = next.owner
      next.go()
    }
  }

  // La partie s'est arrêtée (fermée ou plantée) : tout ce qu'elle tenait est rendu.
  drop(owner: string): void {
    this.saves.delete(owner)
    for (const [name, l] of [...this.locks]) {
      l.queue = l.queue.filter((q) => q.owner !== owner)
      if (l.owner === owner) this.unlock(owner, name)
    }
  }
}

export interface Guard {
  claim(save: string): Promise<boolean>
  release(): Promise<void>
  taken(save: string): Promise<boolean>
  lock(name: string): Promise<void>
  unlock(name: string): Promise<void>
}

export function guardOf(r: Registry, owner: string): Guard {
  return {
    claim: async (s) => r.claim(owner, s),
    release: async () => r.release(owner),
    taken: async (s) => r.taken(owner, s),
    lock: (n) => r.lock(owner, n),
    unlock: async (n) => r.unlock(owner, n)
  }
}

export const registry = new Registry()
let guard: Guard = guardOf(registry, 'p1')
export const setGuard = (g: Guard): void => {
  guard = g
}

export const claimSave = (file: string): Promise<boolean> => guard.claim(file)
export const releaseSave = (): Promise<void> => guard.release()
export const saveTaken = (file: string): Promise<boolean> => guard.taken(file)

// Lire puis réécrire un fichier commun aux deux parties, l'une après l'autre.
export async function withShared<T>(name: string, fn: () => Promise<T>): Promise<T> {
  await guard.lock(name)
  try {
    return await fn()
  } finally {
    await guard.unlock(name)
  }
}

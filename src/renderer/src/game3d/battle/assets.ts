// Modèles des combattants : lus par le processus principal, gardés le temps du combat, préchargés un par un.
import type { MonAssets } from '../types'

export interface Look {
  species: string
  shiny: boolean
  gender: 'M' | 'F' | ''
}

export const lookKey = (l: Look): string => `${l.species}|${l.shiny ? 1 : 0}|${l.gender === 'F' ? 'F' : ''}`

/** derniers modèles lus, gardés d'un combat à l'autre : l'équipe et les adversaires préparés ne sont ni relus ni recalculés */
const KEPT = 14
const recent = new Map<string, MonAssets>()

function remember(key: string, assets: MonAssets): void {
  recent.delete(key)
  recent.set(key, assets)
  for (const old of [...recent.keys()].slice(0, -KEPT)) recent.delete(old)
}

export class Models {
  private cache = new Map<string, Promise<MonAssets | null>>()
  private dead = false
  /** premier message d'erreur de lecture, pour le dire à l'écran */
  error: string | null = null

  /** `read` : appelé pour chaque modèle lu (sa matière refaite se prépare d’avance) */
  constructor(private read?: (assets: MonAssets) => void) {}

  load(look: Look): Promise<MonAssets | null> {
    const key = lookKey(look)
    let found = this.cache.get(key)
    if (!found) {
      const known = recent.get(key)
      const reply = known ? Promise.resolve({ ok: true as const, data: known }) : window.api.battle7.model(look.species, look.shiny, look.gender === 'F')
      found = reply
        .then((r) => {
          if (r.ok) {
            const assets = r.data as MonAssets
            remember(key, assets)
            // même modèle pour les deux sexes : l'autre demande n'aura rien à relire
            const other = lookKey({ ...look, gender: look.gender === 'F' ? '' : 'F' })
            if ((assets as MonAssets & { unisex?: boolean }).unisex && !this.cache.has(other)) this.cache.set(other, Promise.resolve(assets))
            if (!this.dead) this.read?.(assets)
            return assets
          }
          this.error ??= r.error
          return null
        })
        .catch((e: unknown) => {
          this.error ??= String(e)
          return null
        })
      this.cache.set(key, found)
    }
    return found
  }

  /** lit d'avance, l'un après l'autre, sans bloquer l'écran ; `progress` : nombre lu */
  async preload(looks: Look[], progress?: (done: number, total: number) => void): Promise<void> {
    for (let i = 0; i < looks.length && !this.dead; i++) {
      await this.load(looks[i])
      progress?.(i + 1, looks.length)
    }
  }

  dispose(): void {
    this.dead = true
    this.cache.clear()
  }
}

// Ce que la préparation connaît des règles et de la ROM : espèces, objets, icônes, terrains, équipes toutes faites.
import { useEffect, useState } from 'react'
import type { Preset7, SpeciesEntry7 } from '@shared/battle7Ipc'
import type { Icons7, Stage7Info } from '@shared/battle7View'
import type { NamedRef } from '@shared/battle7Types'

export interface Catalog {
  species: SpeciesEntry7[]
  byId: Map<string, SpeciesEntry7>
  items: NamedRef[]
  presets: Preset7[]
  stages: Stage7Info[]
  icons: Icons7 | null
}

export function useCatalog(): { catalog: Catalog | null; error: { error: string; expected?: string } | null } {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [error, setError] = useState<{ error: string; expected?: string } | null>(null)
  useEffect(() => {
    let dead = false
    void (async () => {
      const api = window.api.battle7
      const stages = await api.stages()
      if (!stages.ok) return setError(stages)
      const [species, items, presets, icons] = await Promise.all([api.species(), api.items(), api.presets(), api.icons()])
      if (dead) return
      setCatalog({
        species: species.slice().sort((a, b) => a.num - b.num || a.forme.localeCompare(b.forme)),
        byId: new Map(species.map((s) => [s.id, s])),
        items: items.slice().sort((a, b) => a.name.localeCompare(b.name)),
        presets,
        stages: stages.data,
        icons: icons.ok ? icons.data : null
      })
    })().catch((e: unknown) => setError({ error: String(e) }))
    return () => {
      dead = true
    }
  }, [])
  return { catalog, error }
}

// Zones (route, ville et ses bâtiments, grotte) où le joueur est déjà allé : on ne rejoint un ami que là. Logique pure.
export type ZoneMap = Record<string, number> // « groupe-carte » -> zone (section de la carte)

export interface SeenSave {
  visited?: string[] // cartes de l'extérieur (Vol) : seule trace dans les anciennes sauvegardes
  visitedZones?: number[]
  location?: { group: number; index: number }
}

export function seenZones(save: SeenSave, zones: ZoneMap): Set<number> {
  const out = new Set(save.visitedZones ?? [])
  const keys = [...(save.visited ?? []), ...(save.location ? [`${save.location.group}-${save.location.index}`] : [])]
  for (const k of keys) if (zones[k] !== undefined) out.add(zones[k])
  return out
}

// Carte inconnue = refusé.
export function canJoin(save: SeenSave, zones: ZoneMap, group: number, map: number): boolean {
  const z = zones[`${group}-${map}`]
  return z !== undefined && seenZones(save, zones).has(z)
}

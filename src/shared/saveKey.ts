// Empreinte du contenu d'une partie : deux empreintes égales = rien à sauvegarder.
// Ignorés : la date et le lieu de la sauvegarde, le temps de jeu, et ce que le jeu efface à chaque entrée de carte.
import type { SaveData } from './mon'

const TEMP_FLAGS = 0x20 // drapeaux 0 à 0x1F : temporaires
const TEMP_VARS_START = 0x4000
const TEMP_VARS_END = 0x400f

// L'ordre des champs d'un objet ne compte pas ; celui des listes (équipe, boîtes) compte.
function sortKeys(_k: string, v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v
  const o = v as Record<string, unknown>
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]))
}

export function saveKey(d: SaveData): string {
  const flags = [...new Set(d.story.flags)].filter((f) => f >= TEMP_FLAGS).sort((a, b) => a - b)
  // une variable jamais écrite vaut 0
  const vars = Object.fromEntries(Object.entries(d.story.vars).filter(([k, v]) => v !== 0 && !(Number(k) >= TEMP_VARS_START && Number(k) <= TEMP_VARS_END)))
  return JSON.stringify({ ...d, savedAt: undefined, location: undefined, playSeconds: undefined, story: { ...d.story, flags, vars } }, sortKeys)
}

// Textes des menus changés à la main (outil de dev, F8) : texte d'origine -> nouveau texte.
// Rangés dans le localStorage (partagé avec la fenêtre du Menu développeur).

export type TextOverrides = Record<string, string>

export const OVERRIDES_KEY = 'pokecoop-text-overrides'

/** Remplace un texte s'il est dans la liste ; garde les espaces autour (React colle souvent « Niv.  » + valeur). */
export function applyOverride(text: string, map: TextOverrides): string {
  const key = text.trim()
  if (!key || !(key in map)) return text
  const start = text.indexOf(key)
  return text.slice(0, start) + map[key] + text.slice(start + key.length)
}

export function loadOverrides(): TextOverrides {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY)
    const v: unknown = raw ? JSON.parse(raw) : {}
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: TextOverrides = {}
    for (const [k, s] of Object.entries(v)) if (typeof s === 'string') out[k] = s
    return out
  } catch {
    return {}
  }
}

export function saveOverrides(map: TextOverrides): void {
  try {
    localStorage.setItem(OVERRIDES_KEY, JSON.stringify(map))
  } catch {
    /* stockage indisponible : le changement reste pour cette session */
  }
}

/** Ajoute / retire un remplacement ; un texte remis comme l'original est retiré. */
export function setOverride(map: TextOverrides, original: string, value: string): TextOverrides {
  const key = original.trim()
  const next = { ...map }
  if (!key) return next
  const v = value.trim()
  if (!v || v === key) delete next[key]
  else next[key] = v
  return next
}

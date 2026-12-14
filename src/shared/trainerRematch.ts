// Réglage « Dresseurs reset » : un dresseur battu peut être rebattu 6 h après sa dernière défaite, en allant lui parler.
// Heure de la dernière victoire par numéro de dresseur (ms, Date.now()) gardée dans l'histoire (ScriptState.beaten).

export const REMATCH_DELAY_MS = 6 * 60 * 60 * 1000

// Types de trainerbattle rebattables : simples, doubles et ceux à suite de script (champions d'arène).
// Exclus : 3 (sans texte d'intro : Conseil 4, scènes), 5/7 (revanches de la ROM), 9 (rival).
const REMATCH_TYPES = new Set([0, 1, 2, 4, 6, 8])

export function rematchableType(type: number): boolean {
  return REMATCH_TYPES.has(type)
}

// Prêt pour une revanche : battu (drapeau posé) et dernière victoire il y a au moins 6 h.
// Battu sans heure connue (avant le réglage, ou drapeau posé par la ROM) = prêt.
export function rematchReady(beaten: Record<number, number> | undefined, id: number, now: number): boolean {
  const t = beaten?.[id]
  return t === undefined || now - t >= REMATCH_DELAY_MS
}

// Garde seulement des paires numéro -> heure valides (sauvegarde lue sur disque).
export function cleanBeaten(v: unknown): Record<number, number> {
  const out: Record<number, number> = {}
  if (!v || typeof v !== 'object') return out
  for (const [k, t] of Object.entries(v as Record<string, unknown>)) {
    const id = Number(k)
    if (Number.isInteger(id) && id >= 0 && id < 0x400 && typeof t === 'number' && Number.isFinite(t) && t > 0) out[id] = t
  }
  return out
}

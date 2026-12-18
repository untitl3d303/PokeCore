// Drapeaux « du jour » d'Émeraude (Maître des baies, loterie...) : effacés quand le jour change (commande dotimebasedevents).
export const DAILY_FLAGS_START = 0x920 // vérifié : le script du Maître des baies pose DAILY_FLAGS_START + 0xD (voir romBerries.test.ts)
export const DAILY_FLAGS_END = 0x95f
export const VAR_DAYS = 0x4040 // dernier jour vu (variable sauvegardée)

// Jours depuis le 1er janvier 2000 à l'heure du PC (toujours > 0 : 0 = jamais vu)
export function todayNumber(now = new Date()): number {
  return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2000, 0, 1)) / 86400000) + 1
}

// Jour changé (et pas une horloge reculée) : drapeaux du jour effacés, jour mémorisé ; renvoie vrai si effacés
export function dailyReset(flags: Set<number>, vars: Record<number, number>, today: number): boolean {
  const seen = vars[VAR_DAYS] ?? 0
  if (seen === today || seen > today) return false
  for (let f = DAILY_FLAGS_START; f <= DAILY_FLAGS_END; f++) flags.delete(f)
  vars[VAR_DAYS] = today
  return true
}

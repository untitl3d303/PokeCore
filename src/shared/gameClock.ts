// Temps du jeu (Émeraude : baies, marées, Grotte Tréfonds...). L'heure est celle du PC ; les jours comptent depuis
// le réglage de l'horloge murale (SaveData.clockStart), comme le jeu compte depuis l'horloge de la cartouche.

// Jour local AAAA-MM-JJ (pas d'UTC : minuit = minuit chez le joueur).
export function localDay(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// Jours entiers écoulés depuis le réglage (0 sans réglage ou si l'horloge du PC recule), heure et minute du PC.
export function gameTime(now: Date, clockStart?: string): { days: number; hours: number; minutes: number } {
  let days = 0
  const m = clockStart ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(clockStart) : null
  if (m) {
    const a = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    days = Math.max(0, Math.round((b - a) / 86400000))
  }
  return { days, hours: now.getHours(), minutes: now.getMinutes() }
}

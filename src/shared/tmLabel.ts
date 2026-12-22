// Une ligne de menu de la ROM qui commence par « CT13 » (lots du Casino) reçoit le nom de l'attaque, pris dans la liste
// des noms d'objets (« CT13 Laser Glace »).
export function labelTmOption(option: string, items: readonly string[] | undefined): string {
  const m = /^(CT|TM|CS|HM)\d{2}(?!\d)/.exec(option)
  if (!m || !items) return option
  const full = items.find((n) => n?.startsWith(`${m[0]} `))
  return full && !option.startsWith(full) ? full + option.slice(m[0].length) : option
}

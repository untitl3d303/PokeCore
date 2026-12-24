// Lumière du jour sur le décor DS : la carte est dessinée à midi, l'écran la multiplie par le rapport entre la lumière
// de l'heure et celle de midi (table lue dans la ROM, main/nds/gen4/gen4Daylight). Heure de l'ordinateur ; aucun effet
// sur les règles.

/** Réglages de la journée dans l'ordre : chacun vaut jusqu'à `until` (secondes depuis minuit). */
export type Daylight = { until: number; tint: [number, number, number] }[]

const BLEND = 900 // passage d'un moment au suivant, en secondes

/** Teinte 0xRRGGBB à multiplier sur le décor à l'heure donnée (blanc = comme à midi). */
export function daylightTint(d: Daylight, secs: number): number {
  let i = d.findIndex((s) => secs < s.until)
  if (i < 0) i = d.length - 1
  const here = d[i]
  if (!here) return 0xffffff
  const next = d[(i + 1) % d.length]
  const length = here.until - (i ? d[i - 1].until : 0)
  const span = Math.min(BLEND, length)
  const mix = span > 0 ? Math.min(1, Math.max(0, (secs - (here.until - span)) / span)) : 0
  return here.tint.reduce((out, v, k) => (out << 8) | Math.round(255 * (v + (next.tint[k] - v) * mix)), 0)
}

export const daySeconds = (now: Date): number => now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()

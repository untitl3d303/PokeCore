// Une page du mode 2J scindé ouvre sa partie toute seule : ce qu'elle doit ouvrir est demandé avant le premier affichage.
import { prefsToWrite, type TwinBoot } from '@shared/twin'

let boot: TwinBoot | null = null
export const twinBoot = (): TwinBoot | null => boot

// Réglages de la page 1 à envoyer à la page 2 (chaque page a son propre stockage).
export function readPrefs(): Record<string, string> {
  return Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k) ?? '']))
}

export async function bootTwin(): Promise<void> {
  boot = await window.api.twinBoot().catch(() => null)
  if (!boot?.prefs) return
  const todo = Object.entries(prefsToWrite(boot.prefs, (k) => localStorage.getItem(k), boot.mode))
  if (!todo.length) return
  for (const [k, v] of todo) localStorage.setItem(k, v)
  location.reload() // touches, couleurs et volumes sont lus au tout début de la page
  await new Promise(() => undefined)
}

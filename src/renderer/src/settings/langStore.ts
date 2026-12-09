import type { Lang, LangSetting, LangState } from '@shared/lang'
import { setTrLang } from '@shared/lang/tr'

// Langue des messages écrits par l'appli (réglage gardé côté main dans lang.json), partagée par les écrans.
let state: LangState = { setting: 'auto', lang: 'fr' }
const listeners = new Set<() => void>()
let loaded = false

function set(next: LangState): void {
  state = next
  setTrLang(next.lang)
  for (const l of listeners) l()
}

export const subscribeLang = (l: () => void): (() => void) => {
  listeners.add(l)
  if (!loaded) {
    loaded = true
    void window.api.getLang().then(set).catch(() => undefined)
  }
  return () => listeners.delete(l)
}

export const getLangState = (): LangState => state
export const getLang = (): Lang => state.lang

export function saveLangSetting(v: LangSetting): void {
  void window.api.setLang(v).then(set).catch(() => undefined)
}

// Relit la langue (après l'import d'une autre ROM, en mode auto).
export function reloadLang(): void {
  void window.api.getLang().then(set).catch(() => undefined)
}

// Au lancement de la fenêtre : charge la langue avant le premier affichage (pas de flash en français).
export async function initLang(): Promise<void> {
  loaded = true
  try {
    set(await window.api.getLang())
  } catch {
    // reste en français
  }
}

// Réglage choisi par le joueur (premier démarrage) : promesse pour attendre la langue appliquée.
export async function chooseLang(v: LangSetting): Promise<void> {
  try {
    set(await window.api.setLang(v))
  } catch {
    // non sauvegardé
  }
}

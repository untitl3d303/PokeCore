// Langue des textes que l'appli écrit elle-même en jeu (messages de combat, Sac...).
// Les textes de la ROM (dialogues, noms) restent toujours dans la langue de la ROM.
import { tr } from './tr'

export type Lang = 'fr' | 'en'
export type LangSetting = 'auto' | Lang // auto = langue de la ROM

export const LANG_SETTINGS: LangSetting[] = ['auto', 'fr', 'en']

export function langLabel(id: LangSetting): string {
  return id === 'fr' ? 'Français' : id === 'en' ? 'English' : tr('Auto (langue de la ROM)', 'Auto (ROM language)')
}

export function normalizeLangSetting(v: unknown): LangSetting {
  return v === 'fr' || v === 'en' ? v : 'auto'
}

// Langue d'une ROM d'après la dernière lettre du code de jeu (BPRF -> F = français ; BPRE -> E = anglais).
export function romLang(gameCode: string | undefined): Lang {
  return gameCode?.[3] === 'F' ? 'fr' : gameCode ? 'en' : 'fr'
}

export function resolveLang(setting: LangSetting, gameCode: string | undefined): Lang {
  return setting === 'auto' ? romLang(gameCode) : setting
}

export interface LangState {
  setting: LangSetting
  lang: Lang // langue réellement utilisée
}

// Aides pour traduire des constantes exportées sans figer la langue au chargement du module.
import { tr } from './lang/tr'

// Objet dont chaque valeur est lue dans la langue courante (même forme que { clé: 'texte' }).
export function trRecord(fr: Record<string, string>, en: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of Object.keys(fr)) Object.defineProperty(out, k, { get: () => tr(fr[k], en[k] ?? fr[k]), enumerable: true })
  return out
}

// Tableau dont chaque case est lue dans la langue courante.
export function trList(fr: string[], en: string[]): string[] {
  const out: string[] = []
  fr.forEach((_, i) => Object.defineProperty(out, i, { get: () => tr(fr[i], en[i] ?? fr[i]), enumerable: true }))
  return out
}

// Ajoute à un objet des textes lus dans la langue courante : trObj({ id: 'a' }, { label: ['Oui', 'Yes'] }).
export function trObj<T extends object, K extends string>(base: T, texts: Record<K, [string, string]>): T & Record<K, string> {
  const out = { ...base } as T & Record<K, string>
  for (const k of Object.keys(texts) as K[]) {
    const [fr, en] = texts[k]
    Object.defineProperty(out, k, { get: () => tr(fr, en), enumerable: true })
  }
  return out
}

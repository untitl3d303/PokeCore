import { tr } from '@shared/lang/tr'
import { buildScale, normalizeHex } from '@shared/themeScale'

// Thèmes de l'interface : on redéfinit l'échelle de gris-bleu « slate » de Tailwind (50 à 950), que toute l'interface utilise.
// La variable CSS --accent donne la couleur d'accent (à utiliser à la place des amber en dur).
const STEPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const

export interface UiTheme {
  name: string
  accent: string // couleur d'accent pour l'aperçu
  scale: string[] | null // 11 couleurs du plus clair au plus foncé ; null = thème d'origine
}

export interface CustomTheme {
  bg: string
  accent: string
}
export const DEFAULT_CUSTOM: CustomTheme = { bg: '#14181f', accent: '#22d3ee' }
export const DEFAULT_THEME = 'noirrouge'

export const UI_THEMES: Record<string, UiTheme> = {
  noirrouge: {
    get name() {
      return tr('Noir-Rouge (défaut)', 'Black-Red (default)')
    },
    accent: '#ef4444',
    scale: ['#fafafa', '#f0f0f0', '#d8d8d8', '#b4b4b4', '#8a8a8c', '#5f5f63', '#3f3f44', '#2a2a2e', '#1c1c1f', '#111113', '#08080a']
  },
  perso: { get name() {
      return tr('Perso (tes couleurs)', 'Custom (your colors)')
    }, accent: DEFAULT_CUSTOM.accent, scale: buildScale(DEFAULT_CUSTOM.bg) },
  sombre: { get name() {
      return tr('Sombre bleu', 'Dark blue')
    }, accent: '#fbbf24', scale: null },
  clair: {
    get name() {
      return tr('Clair', 'Light')
    },
    accent: '#d97706',
    // inversé : les « foncés » deviennent clairs et inversement
    scale: ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f1f5f9', '#f8fafc', '#ffffff']
  },
  rougefeu: {
    get name() {
      return tr('Rouge Feu', 'Fire Red')
    },
    accent: '#f97316',
    scale: ['#fef2f2', '#fee2e2', '#fecaca', '#fca5a5', '#d98c8c', '#a85c5c', '#7c3a3a', '#5a2626', '#411a1a', '#2a1010', '#1a0808']
  },
  vertfeuille: {
    get name() {
      return tr('Vert Feuille', 'Leaf Green')
    },
    accent: '#a3e635',
    scale: ['#f0fdf4', '#dcfce7', '#bbf7d0', '#86efac', '#7fbf92', '#4f8f63', '#34694a', '#264f38', '#1a3a28', '#102619', '#08140d']
  },
  minuit: {
    get name() {
      return tr('Minuit', 'Midnight')
    },
    accent: '#38bdf8',
    scale: ['#f0f9ff', '#e0f2fe', '#bae6fd', '#7dd3fc', '#7a9cc4', '#4f6f9a', '#34507a', '#243a5c', '#16243f', '#0b1428', '#050a18']
  }
}

export function applyUiTheme(id: string, custom: CustomTheme = DEFAULT_CUSTOM): void {
  const base = UI_THEMES[id] ?? UI_THEMES[DEFAULT_THEME]
  const t: UiTheme =
    id === 'perso'
      ? { ...base, accent: normalizeHex(custom.accent, DEFAULT_CUSTOM.accent), scale: buildScale(normalizeHex(custom.bg, DEFAULT_CUSTOM.bg)) }
      : base
  const root = document.documentElement
  STEPS.forEach((step, i) => {
    if (t.scale) root.style.setProperty(`--color-slate-${step}`, t.scale[i])
    else root.style.removeProperty(`--color-slate-${step}`)
  })
  root.style.setProperty('--accent', t.accent)
  root.dataset.theme = id
}

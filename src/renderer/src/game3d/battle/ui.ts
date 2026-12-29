// Petits éléments communs aux écrans du combat 3D.
import { TYPE_COLOR } from '@shared/battle'
import { tr } from '@shared/lang/tr'
import type { Effect7, Status7 } from '@shared/battle7Types'

export const typeColor = (key: string): string => (key === 'Fairy' ? '#ec8fe6' : (TYPE_COLOR[key] ?? '#64748b'))

export const BTN = 'hud-btn rounded-xl bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40'
export const seg = (on: boolean): string =>
  `hud-seg rounded-xl px-3 py-1.5 text-sm font-semibold ${on ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`
export const FIELD = 'rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-100'

export const statusChip = (s: Status7): { text: string; color: string } | null =>
  s === ''
    ? null
    : {
        brn: { text: tr('BRÛ', 'BRN'), color: '#ea580c' },
        par: { text: tr('PAR', 'PAR'), color: '#ca8a04' },
        slp: { text: tr('SOM', 'SLP'), color: '#64748b' },
        frz: { text: tr('GEL', 'FRZ'), color: '#0891b2' },
        psn: { text: tr('PSN', 'PSN'), color: '#9333ea' },
        tox: { text: tr('PSN+', 'TOX'), color: '#7e22ce' }
      }[s]

export const effectText = (e: Effect7): string =>
  e === 'super' ? tr('Super efficace', 'Super effective') : e === 'resisted' ? tr('Peu efficace', 'Not very effective') : e === 'immune' ? tr('Sans effet', 'No effect') : ''

export const categoryText = (c: string): string => (c === 'Physical' ? tr('Physique', 'Physical') : c === 'Special' ? tr('Spéciale', 'Special') : tr('Statut', 'Status'))

export const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

export const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy']
export const typeName = (key: string): string => {
  const fr = ['Normal', 'Combat', 'Vol', 'Poison', 'Sol', 'Roche', 'Insecte', 'Spectre', 'Acier', 'Feu', 'Eau', 'Plante', 'Électrik', 'Psy', 'Glace', 'Dragon', 'Ténèbres', 'Fée']
  const i = TYPES.indexOf(key)
  return i < 0 ? key : tr(fr[i], key)
}

// Les 25 natures : identifiant Showdown, nom, statistiques montée et baissée.
import { tr } from '@shared/lang/tr'

const STATS: Record<string, [string, string]> = { atk: ['Atq', 'Atk'], def: ['Déf', 'Def'], spa: ['AtS', 'SpA'], spd: ['DéS', 'SpD'], spe: ['Vit', 'Spe'] }

const LIST: [id: string, fr: string, plus: string, minus: string][] = [
  ['hardy', 'Hardi', '', ''], ['lonely', 'Solo', 'atk', 'def'], ['brave', 'Brave', 'atk', 'spe'], ['adamant', 'Rigide', 'atk', 'spa'], ['naughty', 'Mauvais', 'atk', 'spd'],
  ['bold', 'Assuré', 'def', 'atk'], ['docile', 'Docile', '', ''], ['relaxed', 'Relax', 'def', 'spe'], ['impish', 'Malin', 'def', 'spa'], ['lax', 'Lâche', 'def', 'spd'],
  ['timid', 'Timide', 'spe', 'atk'], ['hasty', 'Pressé', 'spe', 'def'], ['serious', 'Sérieux', '', ''], ['jolly', 'Jovial', 'spe', 'spa'], ['naive', 'Naïf', 'spe', 'spd'],
  ['modest', 'Modeste', 'spa', 'atk'], ['mild', 'Doux', 'spa', 'def'], ['quiet', 'Discret', 'spa', 'spe'], ['bashful', 'Pudique', '', ''], ['rash', 'Foufou', 'spa', 'spd'],
  ['calm', 'Calme', 'spd', 'atk'], ['gentle', 'Gentil', 'spd', 'def'], ['sassy', 'Malpoli', 'spd', 'spe'], ['careful', 'Prudent', 'spd', 'spa'], ['quirky', 'Bizarre', '', '']
]

export const natures = (): { id: string; label: string }[] =>
  LIST.map(([id, fr, plus, minus]) => {
    const name = tr(fr, id[0].toUpperCase() + id.slice(1))
    const stat = (k: string): string => tr(STATS[k][0], STATS[k][1])
    return { id, label: plus ? `${name} (+${stat(plus)} −${stat(minus)})` : name }
  }).sort((a, b) => a.label.localeCompare(b.label))

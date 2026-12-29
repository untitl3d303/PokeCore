// Dix équipes toutes faites (choix à nous), chacune avec une Méga-Évolution (la première espèce de la liste).
import type { Set7 } from '@shared/battle7Types'
import type { Preset7 } from '@shared/battle7Ipc'
import { trPick } from '@shared/lang/tr'
import { DEFAULT_LEVEL7, readySet } from './battle7Team'

const TEAMS: [id: string, fr: string, en: string, members: string[]][] = [
  ['fire', 'Flammes de Kanto', 'Kanto Flames', ['charizardmegax', 'lapras', 'jolteon', 'nidoking', 'snorlax', 'gengar']],
  ['grass', 'Jardin ancien', 'Ancient Garden', ['venusaurmega', 'arcanine', 'starmie', 'dragonite', 'clefable', 'magnezone']],
  ['water', 'Marée de Hoenn', 'Hoenn Tide', ['swampertmega', 'breloom', 'ninetales', 'flygon', 'metagross', 'crobat']],
  ['psy', 'Esprits liés', 'Linked Minds', ['gardevoirmega', 'scizor', 'gastrodon', 'infernape', 'weavile', 'togekiss']],
  ['sand', 'Tempête de sable', 'Sand Storm', ['tyranitarmega', 'excadrill', 'garchomp', 'rotomwash', 'ferrothorn', 'clefable']],
  ['rain', 'Sous la pluie', 'Under the Rain', ['mawilemega', 'pelipper', 'kingdra', 'ludicolo', 'ferrothorn', 'zapdos']],
  ['fight', 'Poings et crocs', 'Fists and Fangs', ['lucariomega', 'gyarados', 'salamence', 'mimikyu', 'conkeldurr', 'chandelure']],
  ['sky', 'Maître du ciel', 'Sky Lord', ['rayquazamega', 'bisharp', 'milotic', 'volcarona', 'hippowdon', 'togekiss']],
  ['ghost', 'Nuit sans lune', 'Moonless Night', ['gengarmega', 'aegislash', 'greninja', 'incineroar', 'primarina', 'tapukoko']],
  ['alola', 'Îles lointaines', 'Far Islands', ['salamencemega', 'decidueye', 'ninetalesalola', 'toxapex', 'kommoo', 'raichualola']]
]

export function presets7(level = DEFAULT_LEVEL7): Preset7[] {
  return TEAMS.map(([id, fr, en, members]) => ({
    id,
    name: trPick(fr, en),
    team: members.map((m, i) => readySet(m, level, i === 0) as Set7)
  }))
}

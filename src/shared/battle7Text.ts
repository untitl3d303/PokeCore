// Noms et phrases du combat de 7e génération. Les noms passent par Names7 (la lecture de la ROM la remplira) ;
// les phrases sont les nôtres (aucune recopiée du jeu).
import { tr } from './lang/tr'
import type { Stat7, Status7 } from './battle7Types'

export interface Names7 {
  species(id: string): string
  move(id: string): string
  ability(id: string): string
  item(id: string): string
  type(type: string): string // clé Showdown : 'Fire'
}

export const STAT_NAMES7 = (stat: Stat7): string =>
  ({
    atk: tr('Attaque', 'Attack'),
    def: tr('Défense', 'Defense'),
    spa: tr('Atq. Spé.', 'Sp. Atk'),
    spd: tr('Déf. Spé.', 'Sp. Def'),
    spe: tr('Vitesse', 'Speed'),
    accuracy: tr('Précision', 'accuracy'),
    evasion: tr('Esquive', 'evasiveness')
  })[stat]

export function statusText7(name: string, status: Status7, on: boolean): string {
  if (!on) return tr(`${name} est guéri.`, `${name} recovered.`)
  switch (status) {
    case 'brn': return tr(`${name} est brûlé !`, `${name} was burned!`)
    case 'par': return tr(`${name} est paralysé !`, `${name} is paralyzed!`)
    case 'slp': return tr(`${name} s'endort !`, `${name} fell asleep!`)
    case 'frz': return tr(`${name} est gelé !`, `${name} was frozen solid!`)
    case 'psn': return tr(`${name} est empoisonné !`, `${name} was poisoned!`)
    case 'tox': return tr(`${name} est gravement empoisonné !`, `${name} was badly poisoned!`)
    default: return ''
  }
}

export function weatherText7(name: string): string {
  return name ? tr(`Météo : ${name}.`, `Weather: ${name}.`) : tr('Le temps redevient normal.', 'The weather cleared.')
}
export const WEATHER7 = (id: string): string =>
  (({
    sunnyday: tr('soleil', 'harsh sunlight'),
    raindance: tr('pluie', 'rain'),
    sandstorm: tr('tempête de sable', 'sandstorm'),
    hail: tr('grêle', 'hail'),
    desolateland: tr('soleil intense', 'extremely harsh sunlight'),
    primordialsea: tr('pluie diluvienne', 'heavy rain'),
    deltastream: tr('vents violents', 'strong winds')
  }) as Record<string, string>)[id] ?? id

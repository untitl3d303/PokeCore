// Conditions d'évolution en une phrase. Numéros de méthode de la 7e génération, contrôlés sur des exemples de la ROM
// (Évoli, Debugant, Cosmovum...) ; les phrases sont les nôtres, les noms viennent de la ROM.
import { tr } from '../lang/tr'

export interface EvoNames {
  item: string
  move: string
  species: string
  type: string
  level: number
  argument: number
}

export function evolutionText(method: number, n: EvoNames): string {
  const lv = n.level ? tr(` (niveau ${n.level})`, ` (level ${n.level})`) : ''
  const up = n.level ? tr(`niveau ${n.level}`, `level ${n.level}`) : tr('monter de niveau', 'level up')
  switch (method) {
    case 1: return tr('Niveau avec une grande amitié', 'Level up with high friendship')
    case 2: return tr('Grande amitié, le jour', 'High friendship, during the day')
    case 3: return tr('Grande amitié, la nuit', 'High friendship, at night')
    case 4: return up
    case 5: return tr('Échange', 'Trade')
    case 6: return tr(`Échange en tenant ${n.item}`, `Trade holding ${n.item}`)
    case 7: return tr('Échange contre son partenaire', 'Trade for its counterpart')
    case 8: return n.item
    case 9: return `${up}, ${tr('Attaque > Défense', 'Attack > Defense')}`
    case 10: return `${up}, ${tr('Attaque = Défense', 'Attack = Defense')}`
    case 11: return `${up}, ${tr('Attaque < Défense', 'Attack < Defense')}`
    case 12:
    case 13: return `${up}, ${tr('selon sa nature cachée', 'depending on a hidden trait')}`
    case 14: return up
    case 15: return `${up}, ${tr('place libre dans l’équipe', 'free party slot')}`
    case 16: return tr('Niveau avec une grande beauté', 'Level up with high beauty')
    case 17: return tr(`${n.item} (mâle)`, `${n.item} (male)`)
    case 18: return tr(`${n.item} (femelle)`, `${n.item} (female)`)
    case 19: return tr(`Niveau le jour en tenant ${n.item}`, `Level up by day holding ${n.item}`)
    case 20: return tr(`Niveau la nuit en tenant ${n.item}`, `Level up at night holding ${n.item}`)
    case 21: return tr(`Niveau en connaissant ${n.move}`, `Level up knowing ${n.move}`)
    case 22: return tr(`Niveau avec ${n.species} dans l’équipe`, `Level up with ${n.species} in the party`)
    case 23: return `${up} (${tr('mâle', 'male')})`
    case 24: return `${up} (${tr('femelle', 'female')})`
    case 25: return tr('Niveau dans un champ magnétique', 'Level up in a magnetic field')
    case 26: return tr('Niveau près d’un rocher moussu', 'Level up near a mossy rock')
    case 27: return tr('Niveau près d’un rocher glacé', 'Level up near an icy rock')
    case 28: return `${up}, ${tr('console retournée', 'console upside down')}`
    case 29: return tr(`Affection et une capacité de type ${n.type}`, `Affection and a ${n.type}-type move`)
    case 30: return `${up}, ${tr('avec un partenaire Ténèbres', 'with a Dark-type ally')}`
    case 31: return `${up}, ${tr('sous la pluie', 'in the rain')}`
    case 32: return `${up}, ${tr('le jour', 'during the day')}`
    case 33: return `${up}, ${tr('la nuit', 'at night')}`
    case 34: return `${up} (${tr('femelle', 'female')})`
    case 36: return `${up}, ${n.argument === 33 ? tr('version Ultra-Lune', 'Ultra Moon') : tr('version Ultra-Soleil', 'Ultra Sun')}`
    case 37:
    case 38: return `${up}, ${method === 37 ? tr('le jour, version Ultra-Soleil', 'by day, Ultra Sun') : tr('la nuit, version Ultra-Lune', 'at night, Ultra Moon')}`
    case 39: return tr('Niveau au mont Lanakila', 'Level up on Mount Lanakila')
    case 40: return `${up}, ${tr('au crépuscule, forme particulière', 'at dusk, special form')}`
    case 41: return `${up}, ${tr('dans l’Ultra-Dimension', 'in Ultra Space')}`
    case 42: return tr(`${n.item} dans l’Ultra-Dimension`, `${n.item} in Ultra Space`)
    default: return tr('Condition particulière', 'Special condition') + lv
  }
}

// Début de l'aventure : l'apparence et le pronom se choisissent à part. Textes à nous (rien de la ROM), au format des
// répliques : \n = ligne, \f = attendre puis effacer. Deux lignes par page, assez courtes pour la boîte de la console.
import { trPick } from './lang/tr'

export interface HeroChoice {
  note: string // dite une fois, juste avant le choix du pronom
  look: string
  confirm: string
  ask: string
  pronouns: readonly [string, string]
}

const FR: HeroChoice = {
  note: 'Nous travaillons sur une\nintégration plus neutre.\f',
  look: 'Quelle apparence veux-tu?',
  confirm: 'Cette apparence te convient?',
  ask: 'Quel pronom veux-tu?',
  pronouns: ['Il', 'Elle']
}
const EN: HeroChoice = {
  note: 'We are working on a more\nneutral integration.\f',
  look: 'Which look do you want?',
  confirm: 'Are you happy with this look?',
  ask: 'Which pronoun do you want?',
  pronouns: ['He', 'She']
}

export const heroChoice = (): HeroChoice => trPick(FR, EN)

// Début de partie de Blanc 2 : discours, apparence (confirmée à l'écran), pronom, nom. Déroulé seul, sans écran ni ROM :
// tout ce qu'il montre et retient passe par `io`. Rien n'est enregistré avant la dernière étape (`apply`).
import { heroChoice } from './heroChoice'
import { tr } from './lang/tr'
import type { Pronoun } from './pronoun'

/** Textes lus dans la ROM ; {DS0} = le nom saisi. */
export interface UnysIntroTexts {
  speech: string[]
  askName: string
  confirmName: [string, string] // première demande, puis après un « Non »
  welcome: string
  outro: string[]
  name: string // nom proposé (celui du profil)
  rival: string
}

export interface UnysIntroChoice { gender: Pronoun; pronoun: Pronoun; name: string }

export interface UnysIntroIo {
  say: (text: string) => Promise<void>
  ask: (text: string) => Promise<boolean> // Oui / Non, le texte reste affiché
  choose: (text: string, options: string[]) => Promise<number>
  name: (title: string, initial: string) => Promise<string | null> // null : garder le nom proposé
  show: (gender: Pronoun) => void // le héros choisi à l'écran
  apply: (choice: UnysIntroChoice) => Promise<void>
}

const named = (text: string, name: string): string => text.replace(/\{DS0\}|\{PLAYER\}/g, name)
/** Coupure de page de nos textes, au format de la boîte de dialogue. */
const paged = (text: string): string => text.replace(/\f/g, '\n\n')
/** Une question suivie d'un choix : pas d'attente de touche à la fin. */
const question = (text: string): string => text.replace(/\s+$/, '')
/** La question de la ROM sur une ligne, pour le titre de la saisie. */
const title = (text: string): string => text.replace(/[\f\r\n]+/g, ' ').trim()

export async function unysIntroFlow(t: UnysIntroTexts, io: UnysIntroIo): Promise<UnysIntroChoice> {
  const ours = heroChoice()
  for (const text of t.speech) await io.say(text)
  let gender: Pronoun
  do {
    gender = (await io.choose(ours.look, [tr('Garçon', 'Boy'), tr('Fille', 'Girl')])) === 1 ? 1 : 0
    io.show(gender)
  } while (!(await io.ask(ours.confirm)))
  const pronoun: Pronoun = (await io.choose(paged(ours.note) + ours.ask, [...ours.pronouns])) === 1 ? 1 : 0
  let name = t.name
  for (let tries = 0; ; tries++) {
    name = (await io.name(title(t.askName), name))?.trim() || name
    if (await io.ask(question(named(t.confirmName[Math.min(tries, 1)], name)))) break
  }
  for (const text of [t.welcome, ...t.outro]) await io.say(named(text, name))
  const choice = { gender, pronoun, name }
  await io.apply(choice)
  return choice
}

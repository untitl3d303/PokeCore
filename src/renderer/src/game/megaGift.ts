import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { tr } from '@shared/lang/tr'

// Ce qu'un champion d'arène donne après son script : le Méga-Bracelet au 3e badge, puis une gemme au choix. Phrases à nous.

export interface MegaGiftDeps {
  say(text: string): Promise<void>
  /** liste au choix ; -1 = annulé (le don reste dû) */
  menu(options: string[]): Promise<number>
  jingle(): void
}

/** À appeler avant le script : le nombre de badges à ce moment (-1 : rien à faire). */
export const megaBefore = (): Promise<number> => (GEN7_PLAYABLE ? window.api.megaBadges().catch(() => -1) : Promise.resolve(-1))

export async function megaAfterScript(before: number, talk: { group: number; index: number; object: number } | undefined, deps: MegaGiftDeps): Promise<void> {
  if (before < 0) return
  let offer = await window.api.megaAfter({ before, talk })
  if (!offer) return
  if (offer.bracelet) {
    deps.jingle()
    await deps.say(tr(`Tiens, prends aussi ce ${offer.braceletName}. Avec la bonne gemme, un de tes {#Mon} pourra méga-évoluer.`, `Here, take this ${offer.braceletName} too. With the right stone, one of your {#Mon} can Mega Evolve.`))
  }
  while (offer && offer.stones > 0) {
    await deps.say(tr('Choisis une Méga-Gemme pour ton équipe.', 'Choose a Mega Stone for your team.'))
    const i = await deps.menu([...offer.choices.map((c) => c.name), tr('Plus tard', 'Later')])
    const pick = offer.choices[i]
    if (!pick) return
    deps.jingle()
    await deps.say(tr(`Tu reçois : ${pick.name} ! ${pick.desc}`, `You received: ${pick.name}! ${pick.desc}`))
    offer = await window.api.megaTake(pick.key)
  }
}

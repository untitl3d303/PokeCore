// Pyramide de Combat côté écran : combat d'un dresseur de l'étage (avec les copies des 3 monstres), « se reposer » (sauvegarde en
// pause puis retour au lanceur). Le reste (étage, objets, dresseurs, Sac de combat) : src/main/pyramid*.ts et les scripts de la ROM.
import { packArg } from '@shared/frontier'
import { BP, EM_BATTLE_PYRAMID, FACILITY_PYRAMID } from '@shared/frontierPyramid'
import type { SaveLocation } from '@shared/mon'

const STATUS_PAUSED = 2 // CHALLENGE_STATUS_PAUSED

export interface PyramidDeps {
  say: (text: string) => Promise<void>
  fight: (defeat: string | undefined) => Promise<boolean> // vrai = gagné
}

// Rend null si le script continue (dresseur battu, maintenant ou avant), sinon le script d'abandon à suivre (défi perdu).
export async function pyramidFight(localId: number, retire: number, d: PyramidDeps): Promise<number | null> {
  if ((await window.api.pyramidCall('beaten', localId)) === true) return null
  const talk = (await window.api.pyramidCall('talk', localId)) as { before: string } | null
  if (!talk) return null
  if (talk.before) await d.say(talk.before)
  const defeat = (await window.api.tentView())?.lose || undefined
  return (await d.fight(defeat)) ? null : retire
}

// trainerbattle de type 9. Hors d'un étage de la Pyramide (info absente), undefined : la VM joue le combat de dresseur normal
// (à Kanto, le type 9 est le combat du rival), même en mode silencieux.
export async function pyramidHook(info: { retire: number } | undefined, silent: boolean, localId: number | undefined, d: PyramidDeps): Promise<number | null | undefined> {
  if (!info) return undefined
  if (silent || localId === undefined) return null
  return pyramidFight(localId, info.retire, d)
}

export const pyramidCanSpot = async (localId: number): Promise<boolean> => (await window.api.pyramidCall('beaten', localId)) === false

// « Se reposer » : le défi est sauvegardé en pause à l'endroit du joueur ; il reprendra là.
export async function pyramidRest(here: SaveLocation | null): Promise<void> {
  await window.api.tentSpecial(EM_BATTLE_PYRAMID, [packArg(BP.SAVE, 0, FACILITY_PYRAMID, 0), STATUS_PAUSED, 0], here)
}

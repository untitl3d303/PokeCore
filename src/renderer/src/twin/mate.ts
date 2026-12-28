// « Ensemble » : relie cette moitié à l'autre dès l'ouverture, puis prépare la partie commune (sauvegarde multi des deux).
import { addPlayer, newMulti, setHost, type MultiSave } from '@shared/coop/multiSave'
import type { Region } from '@shared/game'
import { randomName } from '../net/autoConnect'
import { MateLink } from '../net/mateLink'
import { setMate } from '../net/session'
import { getTwin, subscribeTwin } from './twinState'

// Mon nom en ligne ; créé ici si je n'ai encore jamais été en ligne.
async function myName(): Promise<string> {
  const saved = (await window.api.getProfile()).username
  if (saved) return saved
  const name = randomName()
  await window.api.setProfile({ username: name })
  return name
}

export async function openMate(): Promise<MateLink> {
  const link = new MateLink(await myName(), { post: window.api.twinNet, listen: window.api.onTwinNet })
  setMate(link)
  const off = subscribeTwin(() => {
    if (getTwin()) return
    off()
    link.close() // l'autre partie s'est fermée : je continue seul
    setMate(null)
  })
  return link
}

// La sauvegarde multi de la partie 1 : celle déjà liée à cet emplacement (l'autre joueur y entre s'il n'y était pas), sinon une neuve.
export function twinGroup(list: MultiSave[], slotId: string, me: string, mate: string, region: Region): MultiSave {
  const old = list.filter((m) => m.slotId === slotId && !m.kicked && m.started)
  const known = old.find((m) => m.players.includes(mate)) ?? old[0]
  if (!known) return newMulti(crypto.randomUUID(), slotId, me, new Date(), region)
  return addPlayer(setHost({ ...known, banned: known.banned.filter((b) => b !== mate) }, me), mate)
}

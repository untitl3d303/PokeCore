// Téléphone de Johto : les appels demandés par l'histoire (« jophone », écrit par nds/hgss/ops/phone).
import { PHONE } from '../johtoPhone'
import { pronounOf } from '../pronoun'
import type { DsContext } from '../sinnohOps'
import { momAnswers } from './johtoSavings'
import type { SinnohOp } from './types'

// numéro (dans la banque du correspondant) des répliques du héros ; celle de l'héroïne suit si elle existe
const ELM = [33, 35, 37, 39] // accident au Labo, l'Oeuf, la Team Rocket à la radio, un cadeau
const OAK = 12
const BAOBA = 2
const MOM = { ask: 22, no: 26 } // « j'économise ton argent ? » : toujours refusé, comme chez elle

/** Le portrait et le nom restent affichés pendant `talk` ; rien ne manque à l'histoire s'ils sont introuvables. */
export async function onPhone(c: DsContext, who: number, talk: () => Promise<void>): Promise<void> {
  await c.host.ds?.('johtoPhone', who)
  try {
    await talk()
  } finally {
    await c.host.closeText?.()
    await c.host.ds?.('johtoPhone', -1)
  }
}

export const johtoPhoneOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jophone') return null
  const [name, mom, elm, oak, baoba] = a
  const who = c.vars[0x8004] ?? -1
  const call = c.vars[0x8006] ?? 0
  const girl = pronounOf(c.host) // répliques par paire : il, elle
  const say = async (ptr: number): Promise<void> => {
    const text = c.textAt(ptr)
    if (text) await c.show(text)
  }
  let talk: (() => Promise<void>) | undefined
  if (who === PHONE.elm && ELM[call] !== undefined) talk = () => say(elm + ELM[call] + girl)
  else if (who === PHONE.oak) talk = () => say(oak + OAK)
  else if (who === PHONE.baoba) talk = () => say(baoba + BAOBA + girl)
  else if (who === PHONE.mom)
    talk = async () => {
      await say(mom + MOM.ask)
      c.decision()
      await c.host.choose?.(momAnswers(), true)
      await say(mom + MOM.no)
    }
  if (!talk) return true
  c.state.buffers[0] = c.textAt(name) // le nom du joueur, cité par les répliques
  await c.host.fade?.(0) // l'écran noirci par le script se rouvre : la carte reste visible pendant l'appel
  await onPhone(c, who, talk)
  await c.host.fade?.(1) // le script rouvre ensuite lui-même
  return true
}

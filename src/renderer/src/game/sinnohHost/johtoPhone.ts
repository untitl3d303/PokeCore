// Appel demandé par un script de Johto : affiche (numéro du correspondant) ou retire (-1) sa fiche.
import { setPhoneCaller } from '../phoneStore'
import type { HostDeps, HostPart } from './types'

async function ring(args: unknown[], d: HostDeps): Promise<number> {
  const who = Number(args[0])
  const caller = who < 0 || d.silent ? null : await window.api.johtoPhoneCaller(who).catch(() => null)
  setPhoneCaller(caller)
  return 0
}

export const johtoPhoneHost: HostPart = (op, args, d) => (op === 'johtoPhone' ? ring(args, d) : null)

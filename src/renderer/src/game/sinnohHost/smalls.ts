// Petits restes de Platine : côté fenêtre.
import { getMapCached } from '../neighbors'
import { showPage } from '../marshViews'
import { isBirthday } from '../../settings/birthdayStore'
import type { HostDeps, HostPart } from './types'

async function diploma(d: HostDeps, national: number): Promise<number> {
  const scene = d.scene()
  const here = d.here()
  if (!scene?.isReady() || !here) return 0
  const res = await getMapCached(here.group, here.index)
  const png = res.status === 'ok' ? res.map.dsDiploma?.[national] : undefined
  if (png) await showPage(scene, png, 256, 192)
  return 0
}

export const smallsHost: HostPart = (op, args, d) => {
  if (op === 'birthday') return isBirthday() ? 1 : 0 // même pour une scène muette : c'est une réponse
  if (op !== 'diploma') return null
  return d.silent ? 0 : diploma(d, Number(args[0]))
}

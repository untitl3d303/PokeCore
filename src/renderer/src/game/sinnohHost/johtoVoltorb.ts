// Voltorbataille demandée par un script du Casino : 1 jouée, -1 impossible à montrer.
import { playJohtoVoltorb } from '../johtoVoltorb'
import type { HostPart } from './types'

export const johtoVoltorbHost: HostPart = (op, _args, d) => {
  if (op !== 'jovoltorb') return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  return playJohtoVoltorb(scene).catch((e) => (console.error('[johto] voltorbataille', e), -1))
}

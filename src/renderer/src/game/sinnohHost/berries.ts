// Plants de baies : la carte redessine ce que le script vient de changer.
import type { HostPart } from './types'

export const berriesHost: HostPart = (op, _args, d) => {
  if (op !== 'berries') return null
  d.scene()?.refreshPlants()
  return 0
}

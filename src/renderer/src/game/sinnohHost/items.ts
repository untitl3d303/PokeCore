// Objets, argent, boutiques : ce que la fenêtre fait pour les scripts de Sinnoh.
import { boxAt, setBox } from '../sinnohBoxStore'
import type { HostPart } from './types'

const BOX_SHOW = 0
const BOX_HIDE = 1
const BOX_MONEY = 0

async function box(action: number, kind: number, line: string, title: string): Promise<number> {
  const was = boxAt(kind)
  if (action === BOX_HIDE) {
    setBox(kind, null)
    if (kind !== BOX_MONEY) setBox(2, null) // HeartGold ferme ainsi la boîte des PCo
  }
  else if (action === BOX_SHOW || was) {
    const amount = kind === BOX_MONEY ? (await window.api.getTrainerCard()).money : await window.api.storyOp('checkcoins', [])
    setBox(kind, { line: was?.line ?? (line || (kind === BOX_MONEY ? '{DS0} ₽' : '{DS0}')), title: was?.title ?? title, amount })
  }
  return 0
}

export const itemsHost: HostPart = (op, args, d) => {
  if (op !== 'box') return null
  return d.silent ? 0 : box(Number(args[0]), Number(args[1]), String(args[2]), String(args[3]))
}

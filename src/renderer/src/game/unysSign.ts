// Panneaux d'Unys : le message qui suit s'affiche dans le panneau de la ROM, au style que le script demande.
import type { DsUi } from '@shared/dsUi'
import { decodeDsImages } from './dsSkin'
import { setSignBoard } from './signStore'

const TEXT = { x: 17, y: 9, textWidth: 224 } // dans le panneau de 256x48

export async function unysSignBoard(style: number, ancient = false): Promise<number> {
  const ui: DsUi | null | undefined = await window.api.getDsUi?.().catch(() => null)
  const sign = ui?.signs?.[style] ?? ui?.signs?.[0]
  if (!sign) return 0
  const image = (await decodeDsImages(sign.image)) as { width: number; height: number; rgba: Uint8Array }
  setSignBoard({ ...image, ...TEXT, ...(ancient ? { ancient } : {}), ink: sign.ink, shadow: sign.shadow })
  return 0
}

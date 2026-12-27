import { SE } from '../audio'
import type { NurseTexts } from '@shared/nurse'
import type MapScene from './MapScene'

// Images de la machine de soin du Centre (cache de la ROM), prêtes à dessiner ; null : soin sans animation.
export async function healImage(texts: NurseTexts | null): Promise<HTMLImageElement | null> {
  if (!texts?.fxPngBase64) return null
  try {
    const img = new Image()
    img.src = `data:image/png;base64,${texts.fxPngBase64}`
    await img.decode()
    return img
  } catch {
    return null
  }
}

// Émeraude : la machine demandée par le script de l'infirmière (dofieldeffect) ; il attend qu'elle ait fini.
export async function playCenterMachine(scene: MapScene | null): Promise<void> {
  const texts = await window.api.getNurse()
  const img = await healImage(texts)
  if (!scene || !img) return
  const n = await window.api.storyOp('getpartysize', [])
  await scene.healMachine(n, img, texts?.fxMeta, SE.healFanfareEmerald)
}

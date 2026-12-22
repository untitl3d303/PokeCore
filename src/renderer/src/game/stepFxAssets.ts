// Images des effets de terrain (lues dans la ROM, cache) : chargées une fois par région, planches Phaser par scène.
import type Phaser from 'phaser'
import type { StepFxMeta } from '@shared/stepFxRules'
import { addPaddedSheet } from './paddedSheet'
import { onRomRegionChange } from './neighbors'

export interface StepFxAssets {
  meta: StepFxMeta
  images: Record<number, HTMLImageElement>
}

let pending: Promise<StepFxAssets | null> | null = null
onRomRegionChange(() => (pending = null))

async function load(): Promise<StepFxAssets | null> {
  const data = await window.api.getStepFx()
  if (!data) return null
  const images: Record<number, HTMLImageElement> = {}
  await Promise.all(
    Object.entries(data.images).map(async ([id, url]) => {
      const img = new Image()
      img.src = url
      await img.decode()
      images[Number(id)] = img
    })
  )
  return { meta: data.meta, images }
}

export function loadStepFx(): Promise<StepFxAssets | null> {
  pending ??= load().catch(() => null)
  return pending.then((a) => {
    if (!a) pending = null // cache pas encore prêt : nouvel essai à la carte suivante
    return a
  })
}

export const fxKey = (id: number): string => `stepfx-${id}`

export function addFxTextures(scene: Phaser.Scene, assets: StepFxAssets): void {
  for (const [id, sheet] of Object.entries(assets.meta.sheets)) {
    const img = assets.images[Number(id)]
    if (img) addPaddedSheet(scene.textures, fxKey(Number(id)), img, sheet.w, sheet.h)
  }
}

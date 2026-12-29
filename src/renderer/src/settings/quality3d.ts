// Le rendu 3D choisi, partagé entre les réglages, les combats et le {#Dex} 3D.
import { useSyncExternalStore } from 'react'
import type { Quality3d } from '@shared/settings'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'

export function useQuality3d(): [Quality3d, (q: Quality3d) => void] {
  const quality = useSyncExternalStore(subscribeDisplay, () => getDisplay().quality3d)
  return [quality, (quality3d) => saveDisplay({ ...getDisplay(), quality3d })]
}

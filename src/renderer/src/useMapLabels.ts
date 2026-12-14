import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'

import { onRomRegionChange } from './game/neighbors'

let memo: Record<string, string> | null = null
onRomRegionChange(() => (memo = null))

// Noms des lieux (clé « groupe-carte »), lus dans le cache de la ROM de l'utilisateur.
export function useMapLabels(): (group: number, index: number) => string {
  const [labels, setLabels] = useState<Record<string, string>>(memo ?? {})
  useEffect(() => {
    if (memo && Object.keys(memo).length > 0) return
    void window.api.getMapLabels().then((l) => {
      if (Object.keys(l).length > 0) memo = l
      setLabels(l)
    })
  }, [])
  return (group, index) => labels[`${group}-${index}`] ?? tr('lieu inconnu', 'unknown place')
}

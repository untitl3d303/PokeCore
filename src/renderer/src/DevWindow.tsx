import { useCallback, useEffect, useState } from 'react'
import type { SlotSummary } from '@shared/mon'
import DevMenu from './DevMenu'

// Contenu de la fenêtre « Menu développeur » (ouverte par F9 depuis la fenêtre du jeu).
export default function DevWindow() {
  const [slots, setSlots] = useState<SlotSummary[]>([])
  const [slot, setSlot] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const refresh = useCallback((): void => {
    void Promise.all([window.api.listSlots(), window.api.getSaveStatus()]).then(([l, st]) => {
      setSlots(l)
      setSlot(l.some((s) => s.id === st.slotId) ? st.slotId : (l[0]?.id ?? null))
      setReady(true)
    })
  }, [])
  useEffect(refresh, [refresh])
  if (!ready) return null
  return <DevMenu slots={slots} initialSlot={slot} onClose={() => window.close()} onRefresh={refresh} />
}

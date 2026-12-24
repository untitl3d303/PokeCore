import { useEffect, useState } from 'react'
import type { KantoSlotPayload } from '@shared/kantoSlotTypes'
import KantoSlotScreen from './KantoSlotScreen'
import SlotMachineScreen from './SlotMachineScreen'

// Commande de script playslotmachine : la machine du jeu chargé (Rouge Feu / Vert Feuille, sinon Émeraude).
export default function SlotScreen({ luck, onDone }: { luck: number; onDone: () => void }) {
  const [kanto, setKanto] = useState<KantoSlotPayload | null | undefined>(undefined)
  useEffect(() => {
    void window.api.getKantoSlotMachine().then(setKanto, () => setKanto(null))
  }, [])
  if (kanto === undefined) return <div className="absolute inset-0 z-40 bg-black" />
  return kanto ? <KantoSlotScreen data={kanto} luck={luck} onDone={onDone} /> : <SlotMachineScreen luck={luck} onDone={onDone} />
}

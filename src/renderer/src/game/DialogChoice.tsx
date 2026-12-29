import { useState } from 'react'
import { romHud } from '@shared/romHud'
import ChoiceBox from './ChoiceBox'
import { useBoxLook, useDialogFit, useRomGame } from './DialogBox'
import { useDsSocle } from './dsSkin'
import { useBandSocle } from './framePack'
import { DS_DIALOG } from '@shared/dsUi'

interface Props {
  options: string[]
  cursor: number
  onHover: (i: number) => void
  onPick: (i: number) => void
}

// OUI / NON sur la carte, comme « changer de monstre ? » en combat : petite fenêtre collée en haut à droite
// de la boîte de texte. Même gabarit que DialogBox (largeur, bas) et même proportion (240 x 48).
export default function DialogChoice(p: Props) {
  const modern = useBoxLook() === 'hud'
  const gba = romHud(useRomGame()).dialog
  const ds = useBandSocle(useDsSocle())
  const hud = ds ? DS_DIALOG.box : null
  const size = hud ? { width: hud.w, height: hud.h } : gba
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const fit = useDialogFit(slot, size.width)
  // cadre ROM : exactement la place de la boîte de dialogue, qui s'agrandit d'un nombre entier
  const rom = !modern && fit ? { width: (size.width * fit.k) / fit.dpr, height: (size.height * fit.k) / fit.dpr, left: fit.x } : null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-4">
      <div ref={setSlot} className="w-full max-w-3xl">
      <div className="relative w-full" style={rom ?? { aspectRatio: '240 / 48' }}>
        <div className="pointer-events-auto absolute bottom-full right-0" style={modern ? { right: '0.5rem', marginBottom: '0.5rem' } : undefined}>
          <ChoiceBox {...p} />
        </div>
      </div>
      </div>
    </div>
  )
}

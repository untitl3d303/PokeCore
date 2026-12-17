import ChoiceBox from './ChoiceBox'
import { useBoxLook } from './DialogBox'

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
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-4">
      <div className="relative w-full max-w-3xl" style={{ aspectRatio: '240 / 48' }}>
        <div className="pointer-events-auto absolute bottom-full right-0" style={modern ? { right: '0.5rem', marginBottom: '0.5rem' } : undefined}>
          <ChoiceBox {...p} />
        </div>
      </div>
    </div>
  )
}

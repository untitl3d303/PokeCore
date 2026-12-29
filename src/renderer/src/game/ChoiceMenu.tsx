import { useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import ChoiceBox from './ChoiceBox'

interface Props {
  options: string[]
  cancelable: boolean
  initial?: number // entrée surlignée à l'ouverture (ascenseur : étage actuel)
  onPick: (index: number) => void // -1 = annulé (touche B)
}

// Menu de choix des scripts (multichoice) : haut/bas, Entrée/A pour valider, B pour annuler si c'est permis.
// Dessin : ChoiceBox (cadre ROM ou HUD selon Paramètres > Thème > Cadres et dialogues).
export default function ChoiceMenu({ options, cancelable, initial = 0, onPick }: Props) {
  const [sel, setSel] = useState(initial < options.length ? initial : 0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat && !menuDirection(e.keyCode)) return // touche tenue depuis le texte : ne choisit pas à la place du joueur
      if (isBackKey(e)) {
        e.preventDefault()
        if (cancelable) onPick(-1)
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir === 'up' || dir === 'left') {
        e.preventDefault()
        setSel((s) => (s + options.length - 1) % options.length)
      } else if (dir === 'down' || dir === 'right') {
        e.preventDefault()
        setSel((s) => (s + 1) % options.length)
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        onPick(sel)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options.length, cancelable, onPick, sel])

  return (
    <div className="absolute bottom-40 right-6 z-10">
      <ChoiceBox options={options} cursor={sel} onHover={setSel} onPick={onPick} />
    </div>
  )
}

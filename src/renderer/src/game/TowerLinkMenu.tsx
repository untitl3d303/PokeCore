// Fenêtre de la Tour à deux (invitation, choix de l'ami, attente, abandon) : mêmes touches que les autres menus (clavier, manette par
// ses touches), souris en plus. Elle passe avant le combat ouvert en dessous et la carte : les touches ne vont qu'à elle.
import { useEffect, useRef, useState } from 'react'
import ChoiceBox from './ChoiceBox'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

interface Props {
  text: string
  options: string[]
  cancel: number // entrée choisie par la touche Retour
  onPick: (i: number) => void
  dim?: boolean // faux : bandeau dans un coin (invitation)
}

export default function TowerLinkMenu({ text, options, cancel, onPick, dim = true }: Props) {
  const [sel, setSel] = useState(0)
  const cursor = Math.min(sel, options.length - 1)
  const born = useRef(Date.now())
  const pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      const back = isBackKey(e)
      const ok = isConfirmKey(e.keyCode)
      if (!dir && !back && !ok) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (dir === 'up' || dir === 'left') return setSel((s) => (s + options.length - 1) % options.length)
      if (dir === 'down' || dir === 'right') return setSel((s) => (s + 1) % options.length)
      // touche tenue ou appui parti pour un dialogue juste avant : ne choisit rien à la place du joueur
      if (e.repeat || Date.now() - born.current < 400) return
      pick.current(back ? cancel : cursor)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [options.length, cancel, cursor])

  return (
    <div className={dim ? 'fixed inset-0 z-[63] flex flex-col items-center justify-center gap-4 bg-black/50' : 'fixed right-3 top-3 z-[63] flex max-w-sm flex-col items-end gap-2'}>
      <div className="max-w-md rounded-xl border border-slate-600 bg-slate-900 p-4 text-sm text-white">{text}</div>
      <ChoiceBox options={options} cursor={cursor} onHover={setSel} onPick={(i) => pick.current(i)} />
    </div>
  )
}

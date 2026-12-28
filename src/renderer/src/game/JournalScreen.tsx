// Journal de Platine, ouvert depuis le Sac : une image par jour, la plus récente d'abord, feuilletée comme la console.
import { useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

export default function JournalScreen({ pages, onClose }: { pages: string[]; onClose: () => void }) {
  const [at, setAt] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      const dir = menuDirection(e.keyCode)
      // A ou droite : jour d'avant ; gauche : jour d'après ; B : revient puis ferme
      if (isBackKey(e)) {
        if (at > 0) setAt(at - 1)
        else onClose()
      } else if (isConfirmKey(e.keyCode) || dir === 'right') setAt(Math.min(pages.length - 1, at + 1))
      else if (dir === 'left') setAt(Math.max(0, at - 1))
    }
    // pas tout de suite : la touche qui a ouvert le Journal ne doit pas tourner la page
    const timer = setTimeout(() => window.addEventListener('keydown', onKey), 150)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [at, pages.length, onClose])

  return (
    <div data-menu-lock className="fixed inset-0 z-[80] flex items-center justify-center bg-black" onClick={() => (at + 1 < pages.length ? setAt(at + 1) : onClose())}>
      <img src={pages[at]} alt="" className="h-full w-full object-contain [image-rendering:pixelated]" />
    </div>
  )
}

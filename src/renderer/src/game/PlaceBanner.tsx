// Bandeau du nom de lieu (ShowMapNamePopup) : texte de la ROM, en haut à gauche, qui s'efface seul.
import { useEffect } from 'react'
import { useUnysKit } from './unysKit'
import { UnysBanner } from './unysPlace'

export function PlaceBanner({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500)
    return () => clearTimeout(t)
  }, [text, onDone])
  const unys = useUnysKit()
  if (unys) return <UnysBanner text={text} />
  return <div className="pointer-events-none absolute left-2 top-2 z-30 rounded border-2 border-slate-500 bg-slate-50 px-4 py-1 font-bold text-slate-800 shadow">{text}</div>
}

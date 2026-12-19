import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'

// Petit message façon terminal pendant l'extraction de la ROM (le main prévient quand elle commence :
// rien ne s'affiche tant que le joueur est encore dans le choix du fichier).
export default function ExtractLog({ busy }: { busy: boolean }) {
  const [start, setStart] = useState(0)
  const [now, setNow] = useState(0)
  useEffect(
    () =>
      window.api.onRomExtract(() => {
        setStart(Date.now())
        setNow(Date.now())
      }),
    []
  )
  useEffect(() => {
    if (!busy) setStart(0)
  }, [busy])
  useEffect(() => {
    if (!start) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [start])
  if (!busy || !start) return null
  return (
    <div role="status" className="rounded-lg border border-slate-700 bg-black/70 px-3 py-2 font-mono text-xs leading-5 text-lime-300">
      <div>
        {'> '}
        {tr('extraction de la ROM en cours...', 'extracting ROM...')} {Math.floor((now - start) / 1000)} s
      </div>
      <div className="text-lime-300/70">
        {'> '}
        {tr('ça peut prendre de 15 secondes à 1 minute, une seule fois', 'this can take 15 seconds to 1 minute, only once')}
        <span className="animate-pulse"> █</span>
      </div>
    </div>
  )
}

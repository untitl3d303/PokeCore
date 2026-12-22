import { useEffect, useRef } from 'react'
import type { DiplomaPage } from '@shared/kantoSpecials'
import { getBindings } from './controls'
import { fillText } from './dialogBus'

// Diplôme (special 264) : image et textes de la ROM, écran GBA de 240 x 160 agrandi. A / Entrée ou clic pour fermer ;
// il se ferme seul au bout d'une minute pour ne jamais bloquer le script.
const INK = '#484848'

export default function DiplomaScreen({ page, onDone }: { page: DiplomaPage; onDone: () => void }) {
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const opened = Date.now()
    const close = (): void => {
      if (Date.now() - opened > 800) done.current()
    }
    const key = (e: KeyboardEvent): void => {
      e.stopPropagation()
      if (e.keyCode === getBindings().interact.code || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', key, true)
    const auto = window.setTimeout(() => done.current(), 60000)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.clearTimeout(auto)
    }
  }, [])

  const player = fillText('{PLAYER}')
  const line = (text: string, y: number, x = 120, anchor: 'middle' | 'start' = 'middle') =>
    text.split('\n').map((t, i) => (
      <text key={`${y}-${i}`} x={x} y={y + i * 14 + 11} textAnchor={anchor} fontSize={10} fontWeight={700} fill={INK}>
        {t}
      </text>
    ))
  const fill = (t: string): string => t.replace('{0}', player).replace('{1}', page.region)

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black" onClick={() => done.current()}>
      <svg viewBox="0 0 240 160" className="h-full w-full">
        <image href={`data:image/png;base64,${page.png}`} width={240} height={160} style={{ imageRendering: 'pixelated' }} />
        {line(fill(page.player), 20)}
        {line(fill(page.document), 46)}
        {line(page.studio, 121, 120, 'start')}
      </svg>
    </div>
  )
}

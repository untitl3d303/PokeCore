import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

// Zone qui défile avec la barre du {#Dex} (rail fin gradué, poignée néon à coins coupés ; game/dex.css .dex-scroll),
// pour n'importe quel contenu : la barre native est cachée, la poignée suit scrollTop ; clic ou glisser = aller à cet endroit.
// Style : assets/hud.css .hud-scroll-*. Step 574 (salon coop).
export default function HudScroll({ className = '', inner = '', children }: { className?: string; inner?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [bar, setBar] = useState({ top: 0, h: 100 }) // en % du rail ; h = 100 : tout est visible, pas de barre
  const [drag, setDrag] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = (): void => {
      const max = el.scrollHeight - el.clientHeight
      const h = max <= 1 ? 100 : Math.max(6, (el.clientHeight / el.scrollHeight) * 100)
      const top = max <= 1 ? 0 : (el.scrollTop / max) * (100 - h)
      setBar((o) => (Math.abs(o.top - top) < 0.05 && Math.abs(o.h - h) < 0.05 ? o : { top, h }))
    }
    read()
    el.addEventListener('scroll', read, { passive: true })
    const ro = new ResizeObserver(read)
    ro.observe(el)
    for (const c of el.children) ro.observe(c)
    const mo = new MutationObserver(() => {
      for (const c of el.children) ro.observe(c)
      read()
    })
    mo.observe(el, { childList: true, subtree: true })
    return () => {
      el.removeEventListener('scroll', read)
      ro.disconnect()
      mo.disconnect()
    }
  }, [])

  // la souris tient le milieu de la poignée (même calcul que le {#Dex})
  const scrollTo = (e: PointerEvent<HTMLDivElement>): void => {
    const el = box.current
    if (!el) return
    const r = e.currentTarget.getBoundingClientRect()
    const h = (r.height * bar.h) / 100
    const f = Math.min(1, Math.max(0, (e.clientY - r.top - h / 2) / Math.max(1, r.height - h)))
    el.scrollTop = f * (el.scrollHeight - el.clientHeight)
  }

  return (
    <div className={`hud-scroll ${className}`}>
      <div ref={box} className={`hud-scroll-box ${inner}`}>
        {children}
      </div>
      {bar.h < 100 && (
        <div
          className={`hud-scroll-rail${drag ? ' drag' : ''}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setDrag(true)
            scrollTo(e)
          }}
          onLostPointerCapture={() => setDrag(false)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) scrollTo(e)
          }}
        >
          <div className="hud-scroll-thumb" style={{ height: `${bar.h}%`, top: `${bar.top}%` }} />
        </div>
      )}
    </div>
  )
}

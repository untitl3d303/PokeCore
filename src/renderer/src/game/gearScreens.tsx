// Les deux écrans de l'appareil de poche de Johto (dessin de la ROM, en pixels de la console).
import { useEffect, useState } from 'react'
import type { GearArt, GearOpen } from '@shared/johtoGear'
import DsCanvas from './DsCanvas'
import { tr } from '@shared/lang/tr'
import type { GearCallState, GearTab } from './JohtoGear'

const TAB_X: Record<GearTab, number> = { radio: 56, map: 104, phone: 152, close: 206 } // 48 pixels par onglet
const url = (png: string): string => `data:image/png;base64,${png}`
const pixel = { imageRendering: 'pixelated' } as const

/** Écran du haut : le jour et l'heure de l'ordinateur, avec les chiffres de la ROM. */
export function GearClock({ art, k }: { art: GearArt; k: number }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const two = (n: number): number[] => [Math.floor(n / 10), n % 10]
  // chiffres rangés 1 2 3 4 5 6 7 8 9 0, puis les deux points
  const cell = (d: number): number => (d === 10 ? 10 : (d + 9) % 10)
  const time = [...two(now.getHours()), 10, ...two(now.getMinutes())].map((d) => art.digits[cell(d)])
  const day = art.days[now.getDay()]
  const width = time.reduce((w, c) => w + c.w + 2, -2)
  const img = (c: { png: string; w: number; h: number }, x: number, y: number, key: number | string) => (
    <img key={key} src={url(c.png)} alt="" draggable={false} className="absolute" style={{ ...pixel, left: x * k, top: y * k, width: c.w * k, height: c.h * k }} />
  )
  let x = Math.floor((256 - width) / 2)
  return (
    <div className="relative shrink-0 bg-black" style={{ width: 256 * k, height: 192 * k }}>
      <img src={url(art.clock)} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={pixel} />
      {img(day, Math.floor((256 - day.w) / 2), 26, 'day')}
      {time.map((c, i) => {
        const out = img(c, x, 40, i)
        x += c.w + 2
        return out
      })}
    </div>
  )
}

interface BottomProps {
  data: GearOpen
  k: number
  tab: GearTab
  tabs: Record<GearTab, boolean>
  row: number
  call: GearCallState | null
  dev: { k: number; dpr: number } // points d'écran par pixel de console
  go: (t: GearTab) => void
  pick: (row: number) => void
  next: () => void
  answer: (choice: 0 | 1) => void
}

const ROWS = 6

/** Écran du bas : répertoire ou appel en cours, puis la bande d'onglets. */
export function GearBottom({ data, k, dev, tab, tabs, row, call, go, pick, next, answer }: BottomProps) {
  const first = Math.max(0, Math.min(row - ROWS + 1, data.contacts.length - ROWS))
  const font = { fontSize: 11 * k, lineHeight: `${20 * k}px` }
  const art = call?.art
  return (
    <div className="relative shrink-0 overflow-hidden bg-slate-800 text-slate-100" style={{ width: 256 * k, height: 192 * k }}>
      {!call &&
        data.contacts.slice(first, first + ROWS).map((c, i) => (
          <button
            key={c.id}
            type="button"
            tabIndex={-1}
            onClick={() => pick(first + i)}
            className={`absolute cursor-pointer text-left font-semibold ${first + i === row && tab === 'phone' ? 'bg-yellow-300 text-slate-900' : 'bg-slate-700 hover:bg-slate-600'}`}
            style={{ ...font, left: 8 * k, width: 240 * k, top: (8 + i * 24) * k, paddingLeft: 8 * k }}
          >
            {c.name}
          </button>
        ))}
      {!call && data.contacts.length === 0 && <p style={{ ...font, padding: 8 * k }}>{tr('Aucun numéro.', 'No numbers.')}</p>}
      {call && (
        <button type="button" tabIndex={-1} onClick={next} className="absolute inset-x-0 top-0 cursor-pointer text-left" style={{ height: 160 * k }}>
          {art && (
            <span className="absolute" style={{ left: 8 * k, top: 4 * k }}>
              <DsCanvas img={art} k={dev.k} dpr={dev.dpr} />
            </span>
          )}
          <span className="absolute font-bold text-yellow-200" style={{ ...font, left: (art ? art.width + 16 : 8) * k, top: 8 * k }}>
            {call.name}
          </span>
          <span className="absolute whitespace-pre-line rounded-lg bg-white font-semibold text-slate-900" style={{ fontSize: 10 * k, lineHeight: 1.35, left: 8 * k, right: 8 * k, top: 96 * k, height: 60 * k, padding: 6 * k }}>
            {call.pages[call.page]}
          </span>
        </button>
      )}
      {call?.choice !== undefined &&
        ([0, 1] as const).map((c) => (
          <button
            key={c}
            type="button"
            tabIndex={-1}
            onClick={() => answer(c)}
            className={`absolute cursor-pointer font-semibold ${call.choice === c ? 'bg-yellow-300 text-slate-900' : 'bg-slate-700 text-slate-100'}`}
            style={{ ...font, right: 8 * k, width: 64 * k, top: (44 + c * 24) * k }}
          >
            {c === 0 ? tr('Oui', 'Yes') : tr('Non', 'No')}
          </button>
        ))}
      <div className="absolute inset-x-0 bottom-0" style={{ height: 32 * k, ...pixel, backgroundImage: `url(${url(data.art.tabs)})`, backgroundSize: `${256 * k}px ${64 * k}px` }} />
      {(['radio', 'map', 'phone', 'close'] as const).map((t) => (
        <button
          key={t}
          type="button"
          tabIndex={-1}
          title={{ radio: tr('Radio', 'Radio'), map: tr('Carte', 'Map'), phone: tr('Téléphone', 'Phone'), close: tr('Fermer', 'Close') }[t]}
          disabled={!tabs[t]}
          onClick={() => go(t)}
          className="absolute bottom-0 cursor-pointer disabled:cursor-default"
          style={{
            left: TAB_X[t] * k,
            width: 48 * k,
            height: 32 * k,
            ...pixel,
            // onglet choisi : la rangée du dessous ; pas encore donné : caché par un voile
            ...(t === tab ? { backgroundImage: `url(${url(data.art.tabs)})`, backgroundSize: `${256 * k}px ${64 * k}px`, backgroundPosition: `${-TAB_X[t] * k}px ${-32 * k}px` } : {}),
            ...(tabs[t] ? {} : { background: 'rgba(0,0,0,0.85)' })
          }}
        />
      ))}
    </div>
  )
}

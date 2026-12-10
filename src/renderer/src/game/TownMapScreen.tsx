import { Fragment, useEffect, useState } from 'react'
import { REGION_CELL, REGION_CROP, mapsecAt, type Point, type TownMapData } from '@shared/townMap'
import { isBackKey } from './controls'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'

interface Props {
  here: { group: number; index: number; x: number; y: number } | null // où est le joueur
  canFly: boolean // badge + monstre qui connaît Vol
  onFly: (to: { group: number; index: number; x: number; y: number }) => void
  onClose: () => void
}

const C = REGION_CROP
// position en % de la zone affichée (l'image de la ROM fait 240x160, on n'en montre que la partie utile)
const left = (x: number): string => `${((x - C.x) / C.w) * 100}%`
const top = (y: number): string => `${((y - C.y) / C.h) * 100}%`
const size = (px: number): string => `${(px / C.w) * 100}%`

// Carte de Kanto dessinée par la ROM, en entier dans la fenêtre : position du joueur, grottes, Vol.
export default function TownMapScreen({ here, canFly, onFly, onClose }: Props) {
  const [data, setData] = useState<TownMapData | null | undefined>(undefined)
  const [blink, setBlink] = useState(true)
  const [hover, setHover] = useState<string>('')

  useEffect(() => {
    void window.api.getTownMap(here).then(setData)
    const t = setInterval(() => setBlink((b) => !b), 450)
    return () => clearInterval(t)
  }, [here])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const flyable = data && canFly ? data.fly.filter((f) => data.visited.includes(`${f.group}-${f.index}`)) : []
  const nameAt = (p: Point): string => {
    if (!data) return ''
    const sec = mapsecAt(data.info, p)
    return sec === null ? '' : (data.names[String(sec)] ?? '')
  }
  const hereName = data?.here ? nameAt(data.here) : ''

  return (
    <MenuFrame z={40} backdrop="bg-black/80" className="items-center justify-center">
      <div className="flex w-full items-center justify-between gap-4" style={{ maxWidth: 'min(92vw, calc((100vh - 9rem) * 176 / 144))' }}>
        <h2 className="text-lg font-bold text-slate-100">{tr('🗺 Carte de Kanto', '🗺 Kanto Map')}</h2>
        <span className="truncate text-base font-semibold text-yellow-200">{hover || hereName}</span>
      </div>
      {data === undefined && <p className="text-slate-300">{tr('Chargement…', 'Loading…')}</p>}
      {data === null && <p className="text-slate-300">{tr('Carte indisponible : réimporte ta ROM.', 'Map unavailable: re-import your ROM.')}</p>}
      {data && (
        <div
          className="relative overflow-hidden rounded-xl border-2 border-slate-600"
          style={{ width: 'min(92vw, calc((100vh - 9rem) * 176 / 144))', aspectRatio: `${C.w} / ${C.h}` }}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setHover(nameAt({ x: C.x + ((e.clientX - r.left) / r.width) * C.w, y: C.y + ((e.clientY - r.top) / r.height) * C.h }))
          }}
          onMouseLeave={() => setHover('')}
        >
          <img
            src={`data:image/png;base64,${data.image}`}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none"
            style={{ left: left(0), top: top(0), width: size(240), imageRendering: 'pixelated' }}
          />
          {data.dungeons.map((d, i) =>
            data.icon ? (
              <img
                key={i}
                src={`data:image/png;base64,${data.icon}`}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none -translate-x-1/2 -translate-y-1/2"
                style={{ left: left(d.at.x), top: top(d.at.y), width: size(REGION_CELL), imageRendering: 'pixelated' }}
              />
            ) : (
              <div
                key={i}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border border-white bg-blue-500"
                style={{ left: left(d.at.x), top: top(d.at.y), width: size(5), height: size(5) }}
              />
            )
          )}
          {/* villes : les points rouges de la ROM sont minuscules, on les marque et on écrit leur nom */}
          {data.fly.map((f) => {
            const seen = data.visited.includes(`${f.group}-${f.index}`)
            return (
              <Fragment key={`town-${f.group}-${f.index}`}>
                <div
                  className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${seen ? 'border-white bg-red-500' : 'border-slate-200/80 bg-red-900/70'}`}
                  style={{ left: left(f.at.x), top: top(f.at.y), width: size(7), aspectRatio: '1' }}
                />
                <div
                  className={`pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-1 text-[clamp(9px,1.1vw,13px)] font-semibold leading-tight ${seen ? 'text-white' : 'text-slate-300'}`}
                  style={{ left: left(f.at.x), top: top(f.at.y + 5) }}
                >
                  {f.name}
                </div>
              </Fragment>
            )
          })}
          {flyable.map((f) => (
            <button
              key={f.index}
              type="button"
              tabIndex={-1}
              title={tr(`Voler vers ${f.name}`, `Fly to ${f.name}`)}
              onClick={() => onFly(f)}
              onMouseEnter={() => setHover(tr(`Voler vers ${f.name}`, `Fly to ${f.name}`))}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-300 shadow-[0_0_8px_rgba(253,224,71,0.9)] hover:bg-yellow-200/40"
              style={{ left: left(f.at.x), top: top(f.at.y), width: size(11), aspectRatio: '1' }}
            />
          ))}
          {data.here && blink && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 ring-2 ring-white"
              style={{ left: left(data.here.x), top: top(data.here.y), width: size(5), aspectRatio: '1' }}
            />
          )}
        </div>
      )}
      {data && canFly && <p className="text-sm text-yellow-200">{tr('Vol : clique sur une ville entourée de jaune (villes déjà visitées).', 'Fly: click a town circled in yellow (towns already visited).')}</p>}
      {data && !data.here && <p className="text-sm text-slate-300">{tr('Ce lieu n’est pas sur la carte : ta position n’est pas affichée.', 'This place is not on the map: your position is not shown.')}</p>}
      <button type="button" tabIndex={-1} className="rounded-xl bg-slate-800 px-4 py-1 text-slate-100 hover:bg-slate-700" onClick={onClose}>
        {tr('Fermer (Échap)', 'Close (Esc)')}
      </button>
    </MenuFrame>
  )
}

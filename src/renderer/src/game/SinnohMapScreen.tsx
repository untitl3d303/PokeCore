// Carte de Sinnoh (images de la ROM) : curseur, nom des lieux, position du joueur et de ses amis, villes visitées,
// Vol depuis la carte. Flèches / croix pour déplacer le curseur, Interagir pour voler, Retour pour fermer.
import { useEffect, useState } from 'react'
import { flyAt, placeAt, type SinnohTownData, type SinnohTownFly } from '@shared/sinnohTownMap'
import { mapGeo } from '@shared/johtoTownMap'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'
import MiniMapToggle from './MiniMapToggle'
import { useMenuTabs } from './menuTabs'
import { inUnys } from './unysTalk'
import { useUnysKit } from './unysKit'
import { usePixelBox } from './usePixelBox'
import { MapBar, MapPlaceText } from './mapBar'
import UnysRegion from './unysRegion'
import JohtoRoamMarks from './johtoRoamMarks'

interface Props {
  data: SinnohTownData
  canFly: boolean // badge + monstre qui connaît Vol, dehors
  onFly: (to: SinnohTownFly) => void
  onClose: () => void
}

const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const

export default function SinnohMapScreen({ data, canFly, onFly, onClose }: Props) {
  const me = data.spots.find((s) => s.id === 'me')
  const geo = mapGeo(data)
  const [cursor, setCursor] = useState(() => geo.clamp(me?.x ?? data.cells[0]?.[0] ?? 14, me?.z ?? data.cells[0]?.[1] ?? 17))
  const [blink, setBlink] = useState(true)
  const inTabs = !!useMenuTabs()
  const unys = useUnysKit()
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const size = mapGeo(data).size
  // pixels de la carte tous égaux : facteur entier par rapport aux points de l'écran
  const box = usePixelBox(area, (r, dpr) => ({ k: Math.max(1, Math.floor(Math.min(r.width / size.w, r.height / size.h) * dpr)), x: 0, y: 0 }), `${size.w}x${size.h}`)

  useEffect(() => {
    const t = setInterval(() => setBlink((b) => !b), 450)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) return onClose()
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        setCursor((c) => mapGeo(data).clamp(c.x + STEP[dir][0], c.z + STEP[dir][1]))
      } else if (isConfirmKey(e.keyCode) && !e.repeat && canFly) {
        e.preventDefault()
        const to = flyAt(data, cursor.x, cursor.z)
        if (to) onFly(to)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, cursor, canFly, onFly, onClose])

  if (unys) return <UnysRegion kit={unys} data={data} cursor={cursor} setCursor={setCursor} canFly={canFly} onFly={onFly} onClose={onClose} />

  const left = (px: number): string => `${(px / geo.size.w) * 100}%`
  const top = (px: number): string => `${(px / geo.size.h) * 100}%`
  const place = placeAt(data, cursor.x, cursor.z)
  const name = place === null ? '' : (data.names[place] ?? '')
  const target = canFly ? flyAt(data, cursor.x, cursor.z) : null
  const friends = data.spots.filter((s) => s.id !== 'me')
  const friendsHere = friends.filter((f) => placeAt(data, f.x, f.z) === place && place !== null).map((f) => f.id)

  // une marque posée au milieu d'une case (taille en pixels de l'image)
  const at = (x: number, z: number, w: number) => ({ left: left(geo.pixel(x, z).x), top: top(geo.pixel(x, z).y), width: left(w) })

  const under = (e: React.MouseEvent<HTMLDivElement>): { x: number; z: number } => {
    const r = e.currentTarget.getBoundingClientRect()
    return geo.cell(((e.clientX - r.left) / r.width) * geo.size.w, ((e.clientY - r.top) / r.height) * geo.size.h)
  }

  const map = (width: string) => (
    <div
      className="relative box-content shrink-0 overflow-hidden rounded-xl border-2 border-slate-600"
      style={{ width, aspectRatio: `${geo.size.w} / ${geo.size.h}`, containerType: 'inline-size' }}
      onMouseMove={(e) => {
        const c = under(e)
        setCursor(geo.clamp(c.x, c.z))
      }}
      onClick={(e) => {
        const c = under(e)
        const to = canFly ? flyAt(data, c.x, c.z) : null
        if (to) onFly(to)
      }}
    >
      <img src={canFly && data.flyImage ? data.flyImage : data.image} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" style={{ imageRendering: 'pixelated' }} />
      {/* Vol : la ville visée s'éclaire par à-coups (icône de la ROM) */}
      {canFly && blink && target?.lit && (
        <img src={target.lit.image} alt="" draggable={false} className="pointer-events-none absolute" style={{ left: left(target.lit.x), top: top(target.lit.y), width: left(target.lit.w), imageRendering: 'pixelated' }} />
      )}
      {data.flyPrompt !== undefined && <MapBar prompt={canFly ? data.flyPrompt : null} name={name} />}
      {/* villes déjà visitées (cartes sans icônes dessinées) */}
      {!data.info && data.fly.flatMap((f) =>
        f.cells.map(([x, z]) => (
          <div
            key={`${x},${z}`}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border-2 ${canFly ? 'border-yellow-300 bg-yellow-300/30' : 'border-white/80 bg-white/20'}`}
            style={{ ...at(x, z, geo.step), aspectRatio: '1' }}
          />
        ))
      )}
      {data.roamers && <JohtoRoamMarks marks={data.roamers.map((r) => ({ species: r.species, ...at(r.x, r.z, geo.step * 3) }))} />}
      {friends.map((f) => (
        <div key={f.id} className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ ...at(f.x, f.z, geo.step), overflow: 'visible' }}>
          <div className="aspect-square w-full rounded-full bg-sky-500 ring-2 ring-white" />
          <span className="whitespace-nowrap rounded bg-slate-950/80 px-1 text-[clamp(9px,1.1vw,13px)] font-semibold leading-tight text-white">{f.id}</span>
        </div>
      ))}
      {me &&
        blink &&
        (data.player ? (
          <img src={data.player} alt="" draggable={false} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ ...at(me.x, me.z, data.marks?.player ?? 16), imageRendering: 'pixelated' }} />
        ) : (
          <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 ring-2 ring-white" style={{ ...at(me.x, me.z, 6), aspectRatio: '1' }} />
        ))}
      {data.cursor ? (
        <img src={data.cursor} alt="" draggable={false} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ ...at(cursor.x, cursor.z, data.marks?.cursor ?? 16), imageRendering: 'pixelated' }} />
      ) : (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border-2 border-red-500" style={{ ...at(cursor.x, cursor.z, 9), aspectRatio: '1' }} />
      )}
    </div>
  )

  const info = (
    <>
      <span className="min-h-[1.5rem] text-base font-semibold text-yellow-200">{name}</span>
      <MapPlaceText text={data.info?.[`${cursor.x},${cursor.z}`]} />
      {friendsHere.length > 0 && <span className="text-sm text-sky-300">{friendsHere.join(', ')}</span>}
      {canFly && (
        <p className="text-sm text-yellow-200">{target ? tr(`Voler vers ${target.name} (Interagir)`, `Fly to ${target.name} (Interact)`) : tr('Vol : choisis une ville déjà visitée.', 'Fly: pick a town you already visited.')}</p>
      )}
    </>
  )
  const close = (
    <button type="button" tabIndex={-1} className="rounded-xl bg-slate-800 px-4 py-1 text-slate-100 hover:bg-slate-700" onClick={onClose}>
      {tr('Fermer (Échap)', 'Close (Esc)')}
    </button>
  )
  const title = <h2 className="text-lg font-bold text-slate-100">{inUnys() ? tr('🗺 Carte d’Unys', '🗺 Unova Map') : data.geo ? tr('🗺 Carte de Johto', '🗺 Johto Map') : tr('🗺 Carte de Sinnoh', '🗺 Sinnoh Map')}</h2>

  if (inTabs)
    return (
      <MenuFrame z={40} backdrop="bg-black/80">
        <div className="flex min-h-0 flex-1 gap-5">
          <div className="flex w-52 shrink-0 flex-col gap-3">
            {title}
            {info}
            <div className="mt-auto">
              <MiniMapToggle />
              {close}
            </div>
          </div>
          <div ref={setArea} className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden">
            {box && map(`${(box.k * geo.size.w) / box.dpr}px`)}
          </div>
        </div>
      </MenuFrame>
    )
  return (
    <MenuFrame z={40} backdrop="bg-black/80" className="items-center justify-center">
      {title}
      {map(`min(92vw, calc((100vh - 13rem) * ${geo.size.w} / ${geo.size.h}), calc(94cqmin - 2.2rem), calc((94cqmin - 13rem) * ${geo.size.w} / ${geo.size.h}))`)}
      {info}
      <MiniMapToggle />
      {close}
    </MenuFrame>
  )
}

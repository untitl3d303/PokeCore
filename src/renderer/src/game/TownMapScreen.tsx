import { Fragment, useEffect, useState } from 'react'
import { KANTO_LAYOUT, REGION_CELL, mapsecAt, type Point, type TownMapData } from '@shared/townMap'
import { isBackKey } from './controls'
import MenuFrame from './MenuFrame'
import MiniMapToggle from './MiniMapToggle'
import { useMenuTabs } from './menuTabs'
import { tr } from '@shared/lang/tr'

interface Props {
  here: { group: number; index: number; x: number; y: number } | null // où est le joueur
  canFly: boolean // badge + monstre qui connaît Vol
  onFly: (to: { group: number; index: number; x: number; y: number }) => void
  onClose: () => void
  preload?: TownMapData | null // carte déjà lue (onglets : affichée tout de suite, sans « Chargement… »)
}

// Carte de la région dessinée par la ROM, en entier dans la fenêtre : position du joueur, grottes, Vol.
// Plusieurs cartes (Kanto puis les Îles Sevii) : on ouvre celle où est le joueur ; onglets pour les autres cartes
// déjà découvertes (une ville visitée dessus).
export default function TownMapScreen({ here, canFly, onFly, onClose, preload }: Props) {
  const [data, setData] = useState<TownMapData | null | undefined>(preload)
  const [page, setPage] = useState(preload?.here?.page ?? 0)
  const [blink, setBlink] = useState(true)
  const inTabs = !!useMenuTabs() // ouverte depuis la barre : cadre 16:9 (MenuFrame) au lieu du carré
  const [hover, setHover] = useState<string>('')

  useEffect(() => {
    if (preload === undefined)
      void window.api.getTownMap(here).then((d) => {
        setData(d)
        setPage(d?.here?.page ?? 0)
      })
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

  const C = data?.info.crop ?? KANTO_LAYOUT.crop
  // position en % de la zone affichée (l'image de la ROM fait 240x160, on n'en montre que la partie utile)
  const left = (x: number): string => `${((x - C.x) / C.w) * 100}%`
  const top = (y: number): string => `${((y - C.y) / C.h) * 100}%`
  const size = (px: number): string => `${(px / C.w) * 100}%`
  // le cadre du menu est un carré de 94cqmin (MenuFrame) : l'image doit tenir dans sa largeur utile ET dans sa hauteur
  // restante (titre, onglets, textes, bouton = ~13rem), sinon la carte 3:2 de Hoenn est rognée sur les fenêtres 16:9
  const width = `min(92vw, calc((100vh - 11rem) * ${C.w} / ${C.h}), calc(94cqmin - 2.2rem), calc((94cqmin - 13rem) * ${C.w} / ${C.h}))`

  const seen = (f: { group: number; index: number }): boolean => !!data?.visited.includes(`${f.group}-${f.index}`)
  const flyable = data && canFly ? data.fly.filter((f) => f.at.page === page && seen(f)) : []
  const nameAt = (pg: number, p: Point): string => {
    if (!data) return ''
    const sec = mapsecAt(data.info, pg, p)
    return sec === null ? '' : (data.names[String(sec)] ?? '')
  }
  const hereName = data?.here ? nameAt(data.here.page, data.here) : ''
  // cartes montrées en onglets : la principale, celle du joueur, et celles où il a déjà visité une ville
  const pages = data
    ? data.images.map((_, k) => k).filter((k) => k === 0 || k === data.here?.page || data.fly.some((f) => f.at.page === k && seen(f)))
    : []
  const pageName = (k: number): string => {
    if (!data || k === 0) return data?.region ?? ''
    const towns = data.fly.filter((f) => f.at.page === k).map((f) => f.name)
    return towns.length > 0 ? towns.join(' · ') : tr(`Carte ${k + 1}`, `Map ${k + 1}`)
  }

  // la carte elle-même (image, villes, donjons, Vol, position), à la largeur w
  const mapView = (w: string) =>
    data && (
      <div
        className="relative overflow-hidden rounded-xl border-2 border-slate-600"
        style={{ width: w, aspectRatio: `${C.w} / ${C.h}` }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setHover(nameAt(page, { x: C.x + ((e.clientX - r.left) / r.width) * C.w, y: C.y + ((e.clientY - r.top) / r.height) * C.h }))
        }}
        onMouseLeave={() => setHover('')}
      >
        <img
          src={`data:image/png;base64,${data.images[page] ?? data.images[0]}`}
          alt=""
          draggable={false}
          className="absolute max-w-none select-none"
          style={{ left: left(0), top: top(0), width: size(240), imageRendering: 'pixelated' }}
        />
        {data.dungeons
          .filter((d) => d.at.page === page)
          .map((d, i) =>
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
        {data.fly
          .filter((f) => f.at.page === page)
          .map((f) => (
            <Fragment key={`town-${f.group}-${f.index}`}>
              <div
                className={`pointer-events-none absolute -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-1 text-[clamp(9px,1.1vw,13px)] font-semibold leading-tight ${seen(f) ? 'text-white' : 'text-slate-300'}`}
                style={{ left: left(f.at.x), top: top(f.at.y + 5) }}
              >
                {f.name}
              </div>
            </Fragment>
          ))}
        {flyable.map((f) => (
          <button
            key={f.index}
            type="button"
            tabIndex={-1}
            title={tr(`Voler vers ${f.name}`, `Fly to ${f.name}`)}
            onClick={() => onFly(f)}
            onMouseEnter={() => setHover(tr(`Voler vers ${f.name}`, `Fly to ${f.name}`))}
            className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer bg-transparent"
            style={{ left: left(f.at.x), top: top(f.at.y), width: size(11), aspectRatio: '1' }}
          />
        ))}
        {data.here && data.here.page === page && blink && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 ring-2 ring-white"
            style={{ left: left(data.here.x), top: top(data.here.y), width: size(5), aspectRatio: '1' }}
          />
        )}
      </div>
    )

  const pageTabs = (vertical: boolean) =>
    pages.length > 1 && (
      <div className={vertical ? 'flex flex-col gap-1.5' : 'flex flex-wrap justify-center gap-2'} style={vertical ? undefined : { maxWidth: width }}>
        {pages.map((k) => (
          <button
            key={k}
            type="button"
            tabIndex={-1}
            onClick={() => setPage(k)}
            className={`rounded-lg px-3 py-0.5 text-sm font-semibold ${vertical ? 'text-left' : ''} ${k === page ? 'bg-yellow-300 text-slate-900' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
          >
            {pageName(k)}
            {k === data?.here?.page ? ' •' : ''}
          </button>
        ))}
      </div>
    )
  const status = (
    <>
      {data === undefined && <p className="text-slate-300">{tr('Chargement…', 'Loading…')}</p>}
      {data === null && <p className="text-slate-300">{tr('Carte indisponible : réimporte ta ROM.', 'Map unavailable: re-import your ROM.')}</p>}
    </>
  )
  const notes = (
    <>
      {data && canFly && <p className="text-sm text-yellow-200">{tr('Vol : clique sur une ville déjà visitée.', 'Fly: click a town you already visited.')}</p>}
      {data && !data.here && <p className="text-sm text-slate-300">{tr('Ce lieu n’est pas sur la carte : ta position n’est pas affichée.', 'This place is not on the map: your position is not shown.')}</p>}
    </>
  )
  const closeBtn = (
    <button type="button" tabIndex={-1} className="rounded-xl bg-slate-800 px-4 py-1 text-slate-100 hover:bg-slate-700" onClick={onClose}>
      {tr('Fermer (Échap)', 'Close (Esc)')}
    </button>
  )

  // ouverte depuis la barre (cadre 16:9 à onglets) : titre, ville, cartes, Vol et bouton sur le côté ; la carte prend toute la hauteur
  if (inTabs)
    return (
      <MenuFrame z={40} backdrop="bg-black/80">
        <div className="flex min-h-0 flex-1 gap-5">
          <div className="flex w-52 shrink-0 flex-col gap-3">
            <h2 className="text-lg font-bold text-slate-100">{tr(`🗺 Carte de ${data?.region ?? ''}`, `🗺 ${data?.region ?? ''} Map`)}</h2>
            <span className="min-h-[1.5rem] text-base font-semibold text-yellow-200">{hover || hereName}</span>
            {pageTabs(true)}
            {status}
            {notes}
            <div className="mt-auto">
              <MiniMapToggle />
              {closeBtn}
            </div>
          </div>
          {/* zone de la carte mesurée (container) : la carte y tient en largeur ET en hauteur, sans être rognée */}
          <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center" style={{ containerType: 'size' }}>
            {mapView(`min(100cqw, calc(100cqh * ${C.w} / ${C.h}))`)}
          </div>
        </div>
      </MenuFrame>
    )

  return (
    <MenuFrame z={40} backdrop="bg-black/80" className="items-center justify-center">
      <div className="flex w-full items-center justify-between gap-4" style={{ maxWidth: width }}>
        <h2 className="text-lg font-bold text-slate-100">{tr(`🗺 Carte de ${data?.region ?? ''}`, `🗺 ${data?.region ?? ''} Map`)}</h2>
        <span className="truncate text-base font-semibold text-yellow-200">{hover || hereName}</span>
      </div>
      {pageTabs(false)}
      {status}
      {mapView(width)}
      {notes}
      <MiniMapToggle />
      {closeBtn}
    </MenuFrame>
  )
}

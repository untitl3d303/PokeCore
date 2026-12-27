// Appareil de poche de Johto : l'horloge (écran du haut de la console) et l'écran du bas avec ses onglets (radio,
// carte, répertoire), habillés par la ROM. Onglet en bas à droite ou touche des réglages ; flèches et Entrée,
// manette ou souris. Un onglet n'est actif que si l'histoire l'a donné.
import { useEffect, useRef, useState } from 'react'
import { GEAR_FLAG, RADIO_FLAG, type GearOpen } from '@shared/johtoGear'
import { hasJohtoMapCard } from '@shared/johtoMapCard'
import type { ScriptState } from '@shared/scriptVm'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey, isPaused, menuActionOf, setControlsPaused } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { getPlayRegion } from './neighbors'
import JohtoRadio from './JohtoRadio'
import { GearBottom, GearClock } from './gearScreens'
import { usePixelBox } from './usePixelBox'
import { radioMusic } from './johtoRadioState'

export type GearTab = 'radio' | 'map' | 'phone' | 'close'
export interface GearCallState {
  name: string
  pages: string[]
  page: number
  art: import('@shared/dsImg').Img | null
}

interface Props {
  hidden: boolean
  story: () => ScriptState | null
  at: () => { group: number; index: number } | null
  hasMap: boolean
  openMap: () => void
}

export default function JohtoGear({ hidden, story, at, hasMap, openMap }: Props) {
  const [owned, setOwned] = useState(false)
  const [view, setView] = useState<'off' | 'gear' | 'radio'>('off')
  const read = useRef(story)
  read.current = story

  useEffect(() => {
    const id = window.setInterval(() => setOwned((getPlayRegion() as string) === 'johto' && !!read.current()?.flags.includes(GEAR_FLAG)), 500)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (hidden) setView('off')
  }, [hidden])
  useEffect(() => {
    if (!owned || hidden || view !== 'off') return
    const onKey = (e: KeyboardEvent): void => {
      if (menuActionOf(e.keyCode) !== 'gear' || e.repeat || e.ctrlKey || e.altKey || isPaused()) return
      if ((document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return
      e.preventDefault()
      audio.se('select')
      setView('gear')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [owned, hidden, view])
  // le héros ne marche pas pendant qu'on consulte l'appareil
  useEffect(() => {
    if (view === 'off') return
    setControlsPaused(true)
    return () => setControlsPaused(false)
  }, [view === 'off'])

  if (hidden || !owned) return null
  if (view === 'radio') return <JohtoRadio story={story} at={at} close={() => setView('gear')} />
  if (view === 'off')
    return (
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur()
          audio.se('select')
          setView('gear')
        }}
        className="absolute bottom-0 right-0 z-10 cursor-pointer rounded-tl-lg border-2 border-b-0 border-r-0 border-slate-500 bg-slate-800/90 px-4 py-2 text-sm text-slate-100 hover:bg-slate-700"
      >
        {tr('Matos', 'Gear')}
        {radioMusic() ? ' ♪' : ''}
      </button>
    )
  const flags = story()?.flags ?? []
  return (
    <Gear
      tabs={{ radio: flags.includes(RADIO_FLAG), map: hasMap && hasJohtoMapCard('johto', story()?.vars ?? {}), phone: true, close: true }}
      close={() => setView('off')}
      radio={() => setView('radio')}
      map={() => {
        setView('off')
        openMap()
      }}
    />
  )
}

const ORDER: GearTab[] = ['radio', 'map', 'phone', 'close']

function Gear({ tabs, close, radio, map }: { tabs: Record<GearTab, boolean>; close: () => void; radio: () => void; map: () => void }) {
  const [data, setData] = useState<GearOpen | null>(null)
  const [failed, setFailed] = useState(false)
  const [row, setRow] = useState(0)
  const [call, setCall] = useState<GearCallState | null>(null)
  const [tab, setTab] = useState<GearTab>('phone')
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  // deux écrans de la console côte à côte, en pixels tous égaux
  const box = usePixelBox(el, (r, dpr) => ({ k: Math.max(1, Math.floor(Math.min(r.width / 520, (r.height - 56) / 192) * dpr)), x: 0, y: 0 }), 'gear')

  useEffect(() => {
    void window.api
      .johtoGear()
      .catch(() => null)
      .then((d) => (d ? setData(d) : setFailed(true)))
  }, [])

  const dial = (row: number): void => {
    const c = data?.contacts[row]
    if (!c) return
    audio.se('select')
    void window.api.johtoGearCall(c.id).then((got) => got && setCall({ ...got, page: 0 }))
  }
  const next = (): void => {
    audio.se('select')
    setCall((c) => (c && c.page + 1 < c.pages.length ? { ...c, page: c.page + 1 } : null))
  }
  const go = (t: GearTab): void => {
    if (!tabs[t]) return
    audio.se('select')
    setCall(null)
    if (t === 'close') return close()
    if (t === 'radio') return radio()
    if (t === 'map') return map()
    setTab(t)
  }

  const keys = useRef((_: KeyboardEvent): void => {})
  keys.current = (e) => {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (isBackKey(e)) return call ? setCall(null) : close()
    if (menuActionOf(e.keyCode) === 'gear') return close()
    if (isConfirmKey(e.keyCode)) {
      if (e.repeat) return
      if (call) return next()
      return tab === 'phone' ? dial(row) : go(tab)
    }
    const dir = menuDirection(e.keyCode)
    if (!dir || call) return
    const n = data?.contacts.length ?? 0
    if (dir === 'up' || dir === 'down') {
      if (tab === 'phone' && n) setRow((r) => (r + (dir === 'up' ? n - 1 : 1)) % n)
      return
    }
    // gauche / droite : d'un onglet à l'autre, sans l'ouvrir (Entrée l'ouvre)
    const open = ORDER.filter((t) => tabs[t])
    audio.se('select')
    setTab((t) => open[(open.indexOf(t) + (dir === 'left' ? open.length - 1 : 1)) % open.length])
  }
  useEffect(() => {
    const on = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])

  const k = box ? box.k / box.dpr : 1
  return (
    <div ref={setEl} className="fixed inset-0 z-40 flex select-none flex-col items-center justify-center gap-2 bg-black/90">
      {!data && <p className="text-slate-200">{failed ? tr('L’appareil ne peut pas être affiché.', 'The device cannot be shown.') : tr('Allumage...', 'Turning on...')}</p>}
      {data && box && (
        <div className="flex" style={{ gap: 8 * k }}>
          <GearClock art={data.art} k={k} />
          <GearBottom data={data} k={k} dev={box} tab={tab} tabs={tabs} row={row} call={call} go={go} pick={(i) => { setRow(i); dial(i) }} next={next} />
        </div>
      )}
      <span className="text-sm text-slate-300">{tr('← → : onglets · ↑ ↓ : numéros · Entrée : choisir · Échap : fermer', '← → : tabs · ↑ ↓ : numbers · Enter: choose · Esc: close')}</span>
    </div>
  )
}

// Montre de Sinnoh : un petit onglet dans le coin en bas à droite ; un clic l'ouvre, un autre la range.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Img } from '@shared/dsImg'
import type { ScriptState } from '@shared/scriptVm'
import { EMPTY_WATCH_DATA, WATCH_H, WATCH_HITS, WATCH_RESET, WATCH_TAB, WATCH_UI, watchApps, watchKeys, watchScreen, watchTab, type WatchApp, type WatchArt, type WatchBox, type WatchData, type WatchState } from '@shared/sinnohWatch'
import type { SaveLocation } from '@shared/mon'
import WatchSurface from './SinnohWatchSurface'
import AppSurface from './SinnohWatchAppSurface'
import { MORE_APPS, watchMoreStart, type WatchPrefs } from '@shared/sinnohWatchAppState'
import { audio } from '../audio'
import { tr } from '@shared/lang/tr'
import HudIcon from '../ui/HudIcon'
import DsCanvas from './DsCanvas'
import { getPlayRegion } from './neighbors'

const KEY = 'pokecoop.watch.open'
const APP_KEY = 'pokecoop.watch.app'
const TICK_MS = 250
const DATA_MS = 2000
// applis qui lisent la partie
const NEEDS_DATA: readonly WatchApp[] = ['party', 'friend', 'dowsing', 'berry', 'daycare', 'history', 'map', 'affinity', 'calendar', 'dotart', 'color']

// choix gardés d'une partie à l'autre ; montre rangée au départ
function saved(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function keep(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // stockage bloqué : le choix vaut pour cette fois seulement
  }
}

/** Agrandissement de la montre ouverte, en pixels d'écran. */
const openScale = (dpr: number): number => Math.max(1, Math.round((window.innerHeight * dpr * 0.33) / WATCH_H))
/** Place prise en bas à droite par la montre ouverte et son bouton, en pixels de la page. */
export function watchRoom(): number {
  const dpr = window.devicePixelRatio || 1
  return (WATCH_H * openScale(dpr)) / dpr + 40
}

function useScale(): { open: number; tab: number; dpr: number } {
  const read = (): { open: number; tab: number; dpr: number } => {
    const dpr = window.devicePixelRatio || 1
    const open = openScale(dpr)
    return { open, tab: Math.max(2, Math.ceil(open * 0.75)), dpr } // rangée : jamais sous le double, sinon trop petite
  }
  const [s, set] = useState(read)
  useEffect(() => {
    const on = (): void => set(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return s
}

const icons = new Map<number, Img | null>()
/** Données de la partie, avec les icônes qu'elles demandent (0 = oeuf). */
async function readData(at: SaveLocation | null): Promise<WatchData> {
  const data = await window.api.sinnohWatchData(at)
  const wanted = [0, ...data.party.map((m) => m.dex), ...data.daycare.mons.map((m) => m.dex), ...data.history]
  await Promise.all(
    [...new Set(wanted)].filter((n) => !icons.has(n)).map(async (n) => void icons.set(n, await window.api.sinnohWatchIcon(n)))
  )
  return data
}
const icon = (n: number): Img | null => icons.get(n) ?? null

export default function SinnohWatch({ hidden, story, here }: { hidden: boolean; story: () => ScriptState | null; here: () => SaveLocation | null }) {
  const [art, setArt] = useState<WatchArt | null>(null)
  const [open, setOpen] = useState(() => saved(KEY) === '1')
  const [picked, setPicked] = useState(() => (saved(APP_KEY) ?? 'clock') as WatchApp)
  const [now, setNow] = useState({ apps: '', minute: 0 })
  const [ui, setUi] = useState(WATCH_UI)
  const [steps, setSteps] = useState(0)
  const [data, setData] = useState(EMPTY_WATCH_DATA)
  // compteur, bloc-notes, minuteur... : gardés tant que la partie est ouverte, comme sur la console
  const [more, setMore] = useState(watchMoreStart)
  const read = useRef(story)
  read.current = story
  const where = useRef(here)
  where.current = here
  const { open: k, tab, dpr } = useScale()
  const apps = now.apps ? (now.apps.split(',') as WatchApp[]) : []
  const owned = apps.length > 0
  const name = apps.includes(picked) ? picked : 'clock'
  const shown = !hidden && owned

  useEffect(() => {
    const tick = (): void => {
      const d = new Date()
      const s = read.current()
      const next = {
        apps: (getPlayRegion() as string) === 'sinnoh' ? watchApps(s?.flags ?? [], s?.vars).join(',') : '',
        minute: d.getHours() * 60 + d.getMinutes()
      }
      setNow((old) => (old.apps === next.apps && old.minute === next.minute ? old : next))
    }
    tick()
    const id = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (owned && !art) void window.api.sinnohWatch().then(setArt).catch(() => {})
  }, [owned, art])

  // lu une fois dès que la montre est reçue (le compteur part de là), puis à chaque pas quand il est affiché
  useEffect(() => {
    if (!owned) return
    let alive = true
    const load = (): void => void window.api.sinnohWatchSteps(false).then((n) => alive && setSteps(n)).catch(() => {})
    load()
    const id = shown && open && name === 'steps' ? window.setInterval(load, TICK_MS) : 0
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [owned, shown, open, name])

  useEffect(() => {
    if (!shown || !open || !NEEDS_DATA.includes(name)) return
    let alive = true
    const load = (): void => void readData(where.current()).then((d) => alive && setData(d)).catch(() => {})
    load()
    const id = window.setInterval(load, DATA_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [shown, open, name])

  const state: WatchState = { hours: Math.floor(now.minute / 60), minutes: now.minute % 60, steps, data, icon, more }
  const savePrefs = (patch: WatchPrefs): void => {
    setData((d) => ({ ...d, prefs: { ...d.prefs, ...patch } })) // tout de suite à l'écran
    void window.api.sinnohWatchPrefs(patch).then(() => {
      if (patch.color === undefined) return
      icons.clear() // les couleurs changent : images relues
      void window.api.sinnohWatch().then(setArt).then(() => readData(where.current()).then(setData))
    }).catch(() => {})
  }
  const img = useMemo(() => {
    if (!art) return null
    return open ? watchScreen(art, name, state, ui) : watchTab(art, state)
  }, [art, open, name, now, steps, data, ui, more])

  if (!shown || !img) return null

  const toggle = (v: boolean): void => {
    setOpen(v)
    keep(KEY, v ? '1' : '0')
  }
  const scale = open ? k : tab
  const hit = (box: WatchBox, label: string, act: () => void, id?: number) => {
    const at: CSSProperties = { left: (box.x * scale) / dpr, top: (box.y * scale) / dpr, width: (box.w * scale) / dpr, height: (box.h * scale) / dpr }
    return (
      <button
        key={id}
        type="button"
        tabIndex={-1}
        aria-label={label}
        title={label}
        className="absolute cursor-pointer hover:bg-white/25"
        style={at}
        onClick={(e) => {
          e.currentTarget.blur() // les touches restent au héros
          audio.se('select')
          act()
        }}
      />
    )
  }
  const turn = (by: number): void => {
    const next = apps[(apps.indexOf(name) + by + apps.length) % apps.length]
    setPicked(next)
    setUi(WATCH_UI)
    keep(APP_KEY, next)
  }
  const label = open ? tr('Ranger la montre', 'Put the watch away') : tr('Ouvrir la montre', 'Open the watch')
  return (
    <div className="absolute bottom-0 right-0 z-10" style={{ width: (img.width * scale) / dpr, height: (img.height * scale) / dpr }}>
      <DsCanvas img={img} k={scale} dpr={dpr} />
      {/* même barre transparente que les icônes en haut à gauche */}
      <div className="hud-bar absolute bottom-full right-1 mb-1 flex [&_svg]:h-5 [&_svg]:w-5">
        <button
          type="button"
          tabIndex={-1}
          title={label}
          aria-label={label}
          onClick={(e) => {
            e.currentTarget.blur()
            audio.se('select')
            toggle(!open)
          }}
          className="hud-key inline-flex items-center rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
        >
          <HudIcon name={open ? 'stow' : 'unfold'} />
        </button>
      </div>
      {!open && hit({ x: 0, y: 0, ...WATCH_TAB }, label, () => toggle(true))}
      {open && hit(WATCH_HITS.prev, tr('Écran précédent', 'Previous screen'), () => turn(-1))}
      {open && hit(WATCH_HITS.next, tr('Écran suivant', 'Next screen'), () => turn(1))}
      {open && (name === 'dowsing' || name === 'map') && (
        <WatchSurface key={name} app={name} scale={scale / dpr} state={state} ui={ui} setUi={setUi} setData={setData} reload={() => void readData(where.current()).then(setData).catch(() => {})} />
      )}
      {open && MORE_APPS.includes(name) && <AppSurface key={name} app={name} scale={scale / dpr} more={more} setMore={setMore} prefs={data.prefs ?? {}} save={savePrefs} />}
      {open && watchKeys(name, state, ui).map((key, i) => hit(key.box, tr(...key.label), () => setUi(key.ui), i))}
      {open && name === 'steps' && hit(WATCH_RESET, tr('Remettre à zéro', 'Reset'), () => void window.api.sinnohWatchSteps(true).then(setSteps))}
    </div>
  )
}

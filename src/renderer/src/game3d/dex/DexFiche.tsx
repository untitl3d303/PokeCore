// Fiche d'une espèce : formes en onglets, modèle 3D, texte du {#Dex}, talents, caractéristiques, évolutions.
import { useEffect, useState } from 'react'
import type { DexAssets7, DexEntry7, DexForm7, DexIcons7, DexSheet7 } from '@shared/n3ds/dex'
import { tr, trPick } from '@shared/lang/tr'
import { useQuality3d } from '../../settings/quality3d'
import DexCry from './DexCry'
import DexIcon from './DexIcon'
import DexViewer from './DexViewer'
import { typeColor } from './dexUi'

interface Props {
  species: number
  entries: DexEntry7[]
  icons: DexIcons7
  onOpen: (species: number) => void
}

const STATS = (): string[] => trPick(['PV', 'Attaque', 'Défense', 'Atq. Spé.', 'Déf. Spé.', 'Vitesse'], ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'])
const decimal = (v: number): string => trPick(v.toFixed(1).replace('.', ','), v.toFixed(1))
const chip = (on: boolean): string => `rounded-full px-3 py-1 text-xs font-semibold ${on ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`

export default function DexFiche({ species, entries, icons, onOpen }: Props): React.JSX.Element {
  const [sheet, setSheet] = useState<DexSheet7 | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(0)
  const [female, setFemale] = useState(false)
  const [shiny, setShiny] = useState(false)
  const [quality, setQuality] = useQuality3d()
  const [sun, setSun] = useState(false)
  const [assets, setAssets] = useState<{ key: string; data: DexAssets7 } | null>(null)

  useEffect(() => {
    let live = true
    void window.api.dex7.sheet(species).then((r) => {
      if (!live) return
      if (r.ok) setSheet(r.data)
      else setError(r.error)
    })
    return () => {
      live = false
    }
  }, [species])

  // la femelle qui n'a que son modèle (forme 0) se choisit à part ; les autres formes sont des onglets
  const tabs = sheet?.forms.filter((f) => !(f.female && f.form === 0)) ?? []
  const current: DexForm7 | undefined = tabs[form] ?? tabs[0]
  const she = current?.form === 0 ? sheet?.forms.find((f) => f.female && f.form === 0) : undefined
  const shown = female && she ? she : current
  const key = shown ? `${shown.index}:${shiny}` : ''

  useEffect(() => {
    if (!shown) return
    let live = true
    void window.api.dex7.model(shown.index, shiny).then((r) => {
      if (!live) return
      if (r.ok) setAssets({ key, data: r.data })
      else setError(r.error)
    })
    return () => {
      live = false
    }
  }, [key])

  if (!sheet || !current || !shown) return <div className="flex-1 p-4 text-sm text-slate-400">{error || tr('Lecture de la fiche…', 'Reading the entry…')}</div>

  const iconFor = (s: number, f: number): number => (entries.find((e) => e.species === s && e.form === f && !e.female) ?? entries.find((e) => e.species === s))?.icon ?? 0
  const labelFor = (s: number, f: number): { name: string; form: string } => {
    const e = entries.find((x) => x.species === s && x.form === f) ?? entries.find((x) => x.species === s)
    return { name: e?.name ?? '', form: e?.formName ?? '' }
  }
  const node = (s: number, f: number): React.JSX.Element => (
    <button type="button" tabIndex={-1} onClick={() => onOpen(s)} className={`flex w-24 flex-col items-center rounded-lg py-1 hover:bg-slate-700 ${s === species ? 'bg-slate-700/60' : ''}`}>
      <DexIcon icons={icons} icon={iconFor(s, f)} scale={1} />
      <span className="w-full truncate text-center text-[11px]">{labelFor(s, f).name}</span>
      {labelFor(s, f).form && <span className="w-full truncate text-center text-[10px] text-slate-400">{labelFor(s, f).form}</span>}
    </button>
  )
  const text = sun ? shown.ultraSun : shown.ultraMoon
  const total = shown.stats.reduce((a, b) => a + b, 0)
  const title = 'text-xs font-semibold uppercase tracking-wide text-[var(--accent)]'

  return (
    <div className="flex min-h-0 flex-1 gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {tabs.length > 1 && (
          <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
            {tabs.map((f, i) => (
              <button key={f.index} type="button" tabIndex={-1} aria-pressed={f === current} data-form={f.form} onClick={() => setForm(i)} className={chip(f === current)}>
                {f.formName || tr('Forme de base', 'Base form')}
              </button>
            ))}
          </div>
        )}
        <DexViewer assets={assets?.key === key ? assets.data : null} quality={quality} />
        <div className="flex flex-wrap items-center gap-1">
          {she && (
            <>
              <button type="button" tabIndex={-1} aria-pressed={!female} onClick={() => setFemale(false)} className={chip(!female)}>{tr('Mâle', 'Male')}</button>
              <button type="button" tabIndex={-1} aria-pressed={female} onClick={() => setFemale(true)} className={chip(female)}>{tr('Femelle', 'Female')}</button>
              <span className="w-3" />
            </>
          )}
          <button type="button" tabIndex={-1} data-shiny aria-pressed={shiny} onClick={() => setShiny(!shiny)} className={chip(shiny)}>★ {tr('Chromatique', 'Shiny')}</button>
          <span className="w-3" />
          <button type="button" tabIndex={-1} aria-pressed={quality === 'console'} onClick={() => setQuality('console')} className={chip(quality === 'console')}>{tr('Console', 'Console')}</button>
          <button type="button" tabIndex={-1} aria-pressed={quality === 'enhanced'} onClick={() => setQuality('enhanced')} className={chip(quality === 'enhanced')}>{tr('Amélioré', 'Enhanced')}</button>
          {current && <DexCry species={species} form={current.form} />}
        </div>
      </div>

      <div className="hud-panel flex w-[380px] shrink-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-800/60 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {shown.types.map((t, i) => (
            <span key={t} className="rounded px-3 py-0.5 text-sm font-bold text-white" style={{ background: typeColor(t), textShadow: '0 1px 2px #000a' }}>{shown.typeNames[i]}</span>
          ))}
          <span className="ml-auto text-sm text-slate-300">{decimal(shown.heightCm / 100)} m · {decimal(shown.weightHg / 10)} kg</span>
        </div>
        {shown.requirement && <div className="text-sm text-amber-300">{shown.requirement}</div>}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <span className={title}>{tr('{#Dex}', '{#Dex}')}</span>
            <span className="ml-auto flex gap-1">
              <button type="button" tabIndex={-1} aria-pressed={!sun} onClick={() => setSun(false)} className={chip(!sun)}>{tr('Ultra-Lune', 'Ultra Moon')}</button>
              <button type="button" tabIndex={-1} aria-pressed={sun} onClick={() => setSun(true)} className={chip(sun)}>{tr('Ultra-Soleil', 'Ultra Sun')}</button>
            </span>
          </div>
          {text ? <p className="text-sm leading-snug">{text}</p> : (
            <p className="text-sm text-slate-400">{tr('Le jeu n’a pas de texte pour cette espèce : elle n’est pas dans le {#Dex} d’Alola.', 'The game has no text for this species: it is not in the Alola {#Dex}.')}</p>
          )}
          {text && shown.inherited && <p className="text-[11px] text-slate-500">{tr('Texte de l’espèce : cette forme n’en a pas à elle.', 'Species text: this form has none of its own.')}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <span className={title}>{tr('Talents', 'Abilities')}</span>
          {shown.abilities.map((a) => (
            <div key={a.name} className="text-sm">
              <span className="font-semibold">{a.name}</span>
              {a.hidden && <span className="ml-1 text-[11px] text-slate-400">({tr('caché', 'hidden')})</span>}
              <div className="text-xs text-slate-400">{a.text}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-0.5">
          <span className={title}>{tr('Statistiques de base', 'Base stats')}</span>
          {shown.stats.map((v, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-20 text-slate-400">{STATS()[i]}</span>
              <span className="w-8 text-right font-semibold">{v}</span>
              <span className="h-2 flex-1 overflow-hidden rounded bg-slate-900">
                <span className="block h-full rounded" style={{ width: `${(v / 255) * 100}%`, background: typeColor(shown.types[0]) }} />
              </span>
            </div>
          ))}
          <div className="text-right text-xs text-slate-400">{tr('Total', 'Total')} <strong className="text-slate-100">{total}</strong></div>
        </div>
        {sheet.evolutions.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className={title}>{tr('Évolutions', 'Evolutions')}</span>
            {sheet.evolutions.map((e, i) => (
              <div key={i} className="flex items-center gap-1">
                {node(e.fromSpecies, e.fromForm)}
                <span className="flex-1 text-center text-[11px] leading-tight text-slate-300">{e.how}<br />►</span>
                {node(e.toSpecies, e.toForm)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

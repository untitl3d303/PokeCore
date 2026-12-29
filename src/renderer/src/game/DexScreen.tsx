import { useMemo, useEffect, useState, type PointerEvent } from 'react'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'
import MonIcon from './MonIcon'
import { UNOWN_NUM } from '@shared/unown'
import { GEN7_FIRST } from '@shared/randomizer/options'
import { word } from '@shared/lang/words'
import type { UnysDexOrderKey } from '@shared/unysDexData'
import { useUnysKit } from './unysKit'
import UnysDex from './unysDex'
import { Dex3DOverlay, Dex3DStage } from './Dex3D'
import './dex.css'

interface Props {
  onClose: () => void
}

const KANTO_DEX = Array.from({ length: 151 }, (_, i) => i + 1) // en attendant la liste de la ROM

// Liste en loupe : l'espèce choisie au centre, bien plus grosse (1,3) ; les autres presque pareilles entre elles
// (0,92 puis -0,03 par cran). Positions cumulées pour que les onglets ne se chevauchent pas.
const SPAN = 9 // onglets de chaque côté du choisi (ceux qui sortent du cadre sont cachés)
const TAB_H = 42
const TAB_GAP = 6
const scaleAt = (d: number): number => (d === 0 ? 1.3 : Math.max(0.74, 0.92 - 0.03 * (Math.abs(d) - 1)))
const TAB_Y = (() => {
  const y = new Map<number, number>([[0, 0]])
  for (let k = 1; k <= SPAN; k++) {
    const v = y.get(k - 1)! + (TAB_H * scaleAt(k - 1) + TAB_H * scaleAt(k)) / 2 + TAB_GAP
    y.set(k, v)
    y.set(-k, -v)
  }
  return y
})()
const OFFSETS = Array.from({ length: 2 * SPAN + 1 }, (_, i) => i - SPAN)

// dex : fenêtre large, monstre sans fond à gauche avec sa fiche dessous, liste du dex régional à droite
// (Kanto 151, Hoenn 202 en Émeraude) en onglets penchés et en boucle (au-dessus du premier vient le dernier).
// ● = capturé. Numéro affiché = place dans le dex régional ; sprites, noms et descriptions par numéro national.
export default function DexScreen({ onClose }: Props) {
  const [seen, setSeen] = useState<number[]>([])
  const [caught, setCaught] = useState<number[]>([])
  const [unown, setUnown] = useState(0) // lettre de Zarbi montrée
  const [listed, setListed] = useState<number[]>([]) // espèces des générations 6 et 7 cochées (Random)
  const [usum, setUsum] = useState(false) // ROM d'Ultra-Soleil : la 3D
  const [three, setThree] = useState(0) // fiche 3D ouverte (numéro), 0 : aucune
  const [names, setNames] = useState<string[]>([])
  const [regional, setRegional] = useState<number[]>(KANTO_DEX)
  const [order, setOrder] = useState<'regional' | 'national'>('regional') // tri : dex régional ou national
  // régional : à la suite du dex régional, les autres monstres déjà vus (Random, échanges), par numéro national ;
  // national : 1 à 386 (ou plus si un monstre plus loin a été vu)
  // Blanc 2 : un ordre de la recherche (lu dans sa ROM) remplace la liste, avec les seuls {#Mon} vus
  const [orders, setOrders] = useState<Record<UnysDexOrderKey, number[]> | null>(null)
  const [by, setBy] = useState<UnysDexOrderKey | null>(null)
  const [choosing, setChoosing] = useState(false)
  const dexList = useMemo(() => {
    const sorted = by && orders ? orders[by].filter((n) => seen.includes(n)) : []
    if (sorted.length) return sorted
    if (order === 'national') return [...new Set([...Array.from({ length: Math.max(386, ...seen) }, (_, i) => i + 1), ...listed])].sort((a, b) => a - b)
    const own = new Set(regional)
    return [...regional, ...[...new Set([...seen, ...listed])].filter((n) => n > 0 && !own.has(n)).sort((a, b) => a - b)]
  }, [order, regional, seen, by, orders, listed])
  const noOf = (p: number): string => String(order === 'regional' && p <= regional.length ? p : dexList[p - 1]).padStart(3, '0')
  const [pos, setPos] = useState(1)
  const sel = dexList[pos - 1] ?? 1
  // changement de tri : on reste sur la même espèce
  const [keep, setKeep] = useState<number | null>(null)
  const changeOrder = (o: 'regional' | 'national'): void => {
    if (o === order) return
    setKeep(sel)
    setOrder(o)
  }
  // poignée de la barre : taille = part de la liste visible (environ 13 onglets), 4 % au moins
  const thumbH = Math.min(100, Math.max(4, (13 / Math.max(1, dexList.length)) * 100))
  const [drag, setDrag] = useState(false) // poignée tenue : pas d'animation, elle colle à la souris
  // la souris tient le milieu de la poignée : même calcul que sa position (top = f × (100 % − hauteur))
  const scrollTo = (e: PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect()
    const h = (r.height * thumbH) / 100
    const f = Math.min(1, Math.max(0, (e.clientY - r.top - h / 2) / Math.max(1, r.height - h)))
    setPos(1 + Math.round(f * (dexList.length - 1)))
  }
  useEffect(() => {
    if (keep === null) return
    setPos(Math.max(1, dexList.indexOf(keep) + 1))
    setKeep(null)
  }, [dexList, keep])
  const [info, setInfo] = useState<{ category: string; height: number; weight: number; text: string }[] | null>(null)
  const [sprite, setSprite] = useState<string | null>(null)
  const unys = useUnysKit()
  useEffect(() => {
    if (unys) void window.api.unysDexOrders().then(setOrders, () => null)
  }, [Boolean(unys)]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickOrder = (key: UnysDexOrderKey | null, base?: 'regional' | 'national'): void => {
    setChoosing(false)
    setBy(key)
    if (base) setOrder(base)
    setPos(1)
  }
  const seenSet = useMemo(() => new Set(seen), [seen])
  const caughtSet = useMemo(() => new Set(caught), [caught])
  // place p décalée de d, en boucle sur toute la liste (1..L)
  const wrap = (p: number, d: number): number => {
    const L = dexList.length || 1
    return ((((p - 1 + d) % L) + L) % L) + 1
  }

  useEffect(() => {
    void window.api.getDex().then((d) => {
      setSeen(d.seen)
      setCaught(d.caught)
      setUnown(d.unownSeen ?? 0)
      setListed(d.listed ?? [])
    })
    void window.api.getDexInfo().then(setInfo)
    void window.api.getDsRom().then((d) => setUsum(d.usum === true), () => undefined)
    void window.api.getRegionalDex().then((l) => l.length > 0 && setRegional(l))
    void window.api.getNames().then((n) => setNames(n?.species ?? []))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (three) return // la fiche 3D a la main
      if (isBackKey(e)) {
        onClose()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (!dir) return
      e.preventDefault()
      const step = dir === 'up' ? -1 : dir === 'down' ? 1 : dir === 'left' ? -10 : 10
      setPos((s) => wrap(s, step))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, dexList.length, three])

  useEffect(() => {
    setSprite(null)
    if (!seenSet.has(sel)) return
    let alive = true
    void window.api.getBattleSprites(sel, false, { form: sel === UNOWN_NUM ? unown : 0 }).then((s) => {
      if (alive) setSprite(s.front)
    })
    return () => {
      alive = false
    }
  }, [sel, seenSet, unown])

  const nameOf = (n: number): string | null => (seenSet.has(n) ? names[n] || `${tr('n°', 'No.')}${n}` : null)
  const inDex = new Set(dexList)
  const inKanto = (list: number[]): number => new Set(list.filter((n) => inDex.has(n))).size
  const state = caughtSet.has(sel) ? tr('Capturé', 'Caught') : seenSet.has(sel) ? tr('Vu', 'Seen') : tr('Jamais vu', 'Never seen')

  // modèle animé à la place de l'image pour les générations 6 et 7 ; la fiche 3D pour les autres, à la demande
  const model = usum && sel >= GEN7_FIRST && seenSet.has(sel)
  const overlay = three ? <Dex3DOverlay species={three} seen={seenSet} onClose={() => setThree(0)} /> : null
  const see3d = usum && seenSet.has(sel) && (
    <button type="button" tabIndex={-1} data-voir3d onClick={(e) => (e.currentTarget.blur(), setThree(sel))} className="dex-sort">
      {tr('Voir en 3D', 'View in 3D')}
    </button>
  )

  if (unys)
    return (
      <>
      {see3d && <div className="fixed bottom-2 right-2 z-[55]">{see3d}</div>}
      {overlay}
      <UnysDex
        kit={unys}
        list={dexList}
        pos={pos}
        setPos={setPos}
        noOf={noOf}
        nameOf={nameOf}
        seen={seenSet}
        caught={caughtSet}
        info={info}
        sprite={sprite}
        sort={() => setChoosing(true)}
        sorting={
          choosing
            ? {
                close: () => setChoosing(false),
                rows: [
                  { label: tr('N° régional', 'Regional No.'), run: () => pickOrder(null, 'regional') },
                  { label: tr('N° national', 'National No.'), run: () => pickOrder(null, 'national') },
                  { label: tr('De A à Z', 'A to Z'), run: () => pickOrder('alphabetical') },
                  { label: tr('Plus lourds', 'Heaviest'), run: () => pickOrder('heaviest') },
                  { label: tr('Plus légers', 'Lightest'), run: () => pickOrder('lightest') },
                  { label: tr('Plus grands', 'Tallest'), run: () => pickOrder('tallest') },
                  { label: tr('Plus petits', 'Shortest'), run: () => pickOrder('shortest') }
                ]
              }
            : null
        }
        counts={`${tr('Vus', 'Seen')} ${inKanto(seen)}   ${tr('Pris', 'Caught')} ${inKanto(caught)}`}
        onClose={onClose}
      />
      </>
    )

  return (
    <MenuFrame wide className="dex">
      {overlay}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-4">
          <h2 className="text-xl font-semibold tracking-wide">{word('Dex')}</h2>
          <span className="text-sm text-slate-400">
            {tr('Vus', 'Seen')} <b className="text-slate-100">{inKanto(seen)}</b> · {tr('Capturés', 'Caught')} <b className="text-[var(--accent)]">{inKanto(caught)}</b>
          </span>
          <div className="flex gap-1 self-center">
            {(
              [
                ['regional', tr('Régional', 'Regional')],
                ['national', tr('National', 'National')]
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                aria-pressed={order === id}
                onClick={(e) => {
                  e.currentTarget.blur()
                  changeOrder(id)
                }}
                className="dex-sort"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="text-xs text-slate-400">{tr('↑↓ espèce · ←→ ±10 · B fermer', '↑↓ species · ←→ ±10 · B close')}</div>
        <button type="button" tabIndex={-1} onClick={onClose} className="menu-x shrink-0">
          ✕
        </button>
      </div>
      <div className="flex min-h-0 flex-1 gap-6">
        <div className="flex w-[42%] flex-col">
          <div className="dex-stage flex min-h-0 flex-1 items-center justify-center">
            {model && !three ? (
              <Dex3DStage species={sel} fallback={sprite ? <img key={sel} src={sprite} alt="" className="dex-pop h-48 w-48 max-w-full object-contain" /> : <span className="text-6xl text-slate-700">…</span>} />
            ) : sprite ? (
              // 192 px au plus (3 fois un sprite GBA) ; key = espèce : le petit grossissement rejoue à chaque changement
              <img key={sel} src={sprite} alt="" className="dex-pop h-48 max-h-[85%] w-48 max-w-full object-contain" />
            ) : (
              <span className="text-6xl text-slate-700">?</span>
            )}
          </div>
          <div className="dex-card max-h-[45%] shrink-0 overflow-y-auto overflow-x-hidden pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-2xl font-semibold">
                <span className="dex-num mr-2 text-base">
                  {tr('n°', 'No.')}
                  {noOf(pos)}
                </span>
                {nameOf(sel) ?? '??????????'}
              </span>
              {see3d}
              <span className={`dex-state text-xs ${caughtSet.has(sel) ? 'on' : 'text-slate-500'}`}>{state}</span>
            </div>
            {caughtSet.has(sel) && info?.[sel] && (
              <>
                <div className="mt-1 text-sm text-slate-400">
                  {word('MON')} {info[sel].category} · {tr('Taille', 'Height')} {(info[sel].height / 10).toFixed(1)} m · {tr('Poids', 'Weight')} {(info[sel].weight / 10).toFixed(1)} kg
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">{info[sel].text.split('\n').join(' ')}</p>
              </>
            )}
          </div>
        </div>
        <div className="dex-wheel min-w-0 flex-1" onWheel={(e) => setPos((s) => wrap(s, e.deltaY > 0 ? 1 : -1))}>
          <div className="dex-arrow" />
          {dexList.length > 0 &&
            OFFSETS.map((k) => {
              const p = wrap(pos, k)
              const n = dexList[p - 1]
              const nm = nameOf(n)
              return (
                <button
                  key={p} // clé = place dans le dex : en descendant, chaque onglet glisse vers sa nouvelle place et change de taille

                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    setPos(p)
                  }}
                  className={`dex-tab${k === 0 ? ' sel' : ''}${nm ? '' : ' unk'}`}
                  style={{
                    transform: `translateY(${TAB_Y.get(k)}px) translateY(-50%) scale(${scaleAt(k)})`,
                    opacity: k === 0 ? 1 : Math.max(0.45, 0.85 - 0.06 * (Math.abs(k) - 1)),
                    zIndex: 10 - Math.abs(k)
                  }}
                >
                  <span className="n">{noOf(p)}</span>
                  {nm ? <MonIcon n={n} form={n === UNOWN_NUM ? unown : 0} className="ic" /> : <span className="ic h-8 w-8 shrink-0" />}
                  <span className="nm">{nm ?? '??????????'}</span>
                  <span className="dot">{caughtSet.has(n) ? '●' : ''}</span>
                </button>
              )
            })}
        </div>
        {/* barre de défilement : la poignée montre la place dans la liste ; clic ou glisser = aller à cet endroit */}
        <div
          className={`dex-scroll${drag ? ' drag' : ''}`}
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
          <div className="dex-thumb" style={{ height: `${thumbH}%`, top: `${dexList.length > 1 ? ((pos - 1) / (dexList.length - 1)) * (100 - thumbH) : 0}%` }} />
        </div>
      </div>
    </MenuFrame>
  )
}

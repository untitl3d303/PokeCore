// Boîtes de Blanc 2 : PcScreen garde les données, le clavier et les actions ; ici, l'écran dessiné avec la ROM.
import { useEffect, useState } from 'react'
import { BOX_SIZE, PARTY_MAX, type PcMonView, type PcView } from '@shared/pcStorage'
import type { PcSortKey } from '@shared/pcSort'
import { pixelsOf } from './unysFrames'
import { unysPcScene } from '@shared/unysPcScene'
import { unysList } from '@shared/unysMenus'
import { tr } from '@shared/lang/tr'
import type { Img } from '@shared/dsImg'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

type Spot = { zone: 'party' | 'box'; i: number }

export interface UnysPcProps {
  kit: UnysSkinKit
  view: PcView
  cursor: Spot
  selected: Spot | null
  shown: PcMonView | null | undefined
  note: string
  clickSlot: (slot: number) => void
  clickParty: (i: number) => void
  show: (delta: number) => void
  sort: (key: PcSortKey) => void
  sortAll: boolean
  toggleAll: () => void
  rename: (name: string) => void
  actions: { label: string; run: () => void }[] // sur le {#Mon} choisi
  drop: (from: Spot, to: Spot) => void
  onClose: () => void
}

const icons = new Map<string, Promise<string | null>>()
const keyOf = (m: PcMonView): string => `${m.egg ? 0 : m.dex}-${m.form ?? 0}`
const iconOf = (m: PcMonView): Promise<string | null> => {
  let p = icons.get(keyOf(m))
  if (!p) icons.set(keyOf(m), (p = window.api.getMonIcon(m.egg ? 0 : m.dex, m.form ?? 0).catch(() => null)))
  return p
}

const SORTS = (): [PcSortKey, string][] => [
  ['dex', tr('N° {#Dex}', '{#Dex} No.')],
  ['level', tr('Niveau', 'Level')],
  ['name', tr('Nom A-Z', 'Name A-Z')],
  ['type', tr('Type', 'Type')],
  ['shiny', '★']
]

export default function UnysPc(p: UnysPcProps) {
  const { kit, view } = p
  const slots = view.boxes[view.current] ?? []
  const mons = [...Array.from({ length: BOX_SIZE }, (_, i) => slots[i]), ...Array.from({ length: PARTY_MAX }, (_, i) => view.party[i])]
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    for (const m of mons) if (m) void iconOf(m).then((u) => u && setUrls((o) => (o[keyOf(m)] ? o : { ...o, [keyOf(m)]: u })))
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useImages(mons.map((m) => (m ? urls[keyOf(m)] : null)))
  const small = mons.map((m, i): Img | null => (m && sheets[i] ? { width: 32, height: 32, rgba: sheets[i]!.rgba.subarray(0, 32 * 32 * 4) } : null))
  const [sorting, setSorting] = useState<number | null>(null)
  const [name, setName] = useState<string | null>(null) // nom de boîte en cours de saisie

  const m = p.shown
  const d = m?.detail
  const [big, setBig] = useState<{ key: string; img: Img } | null>(null)
  const bigKey = m && !m.egg ? `${m.dex}-${m.shiny}-${m.form ?? 0}` : ''
  useEffect(() => {
    if (m && bigKey) void window.api.getBattleSprites(m.dex, m.shiny, { form: m.form ?? 0 }).then(async (r) => { if (r.front) setBig({ key: bigKey, img: await pixelsOf(r.front) }) })
  }, [bigKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const info = !m
    ? null
    : {
        dexNo: m.egg ? '' : `${tr('N°', 'No.')} ${String(m.dex).padStart(3, '0')}`,
        species: m.egg ? '' : (d?.species ?? ''),
        name: m.name,
        level: m.egg ? '' : `N.${m.level}`,
        gender: d?.gender === 'M' ? '♂' : d?.gender === 'F' ? '♀' : '',
        types: m.egg ? [] : (d?.types ?? []),
        nature: m.egg ? '' : (d?.nature ?? ''),
        ability: m.egg ? '' : (d?.ability ?? ''),
        item: d?.heldItem ?? tr('Aucun', 'None'),
        moves: m.egg ? [] : (d?.moves.map((mv) => mv.name) ?? [])
      }
  const message = view.message || p.note
  const buttons = [...p.actions.map((a) => a.label), tr('Trier', 'Sort')]
  const base = unysPcScene(kit, kit.art.more, {
    title: `${view.names[view.current]}  ${slots.filter(Boolean).length}/${BOX_SIZE}`,
    wall: view.current,
    slots: small.slice(0, BOX_SIZE),
    party: small.slice(BOX_SIZE),
    cursor: p.cursor,
    selected: p.selected,
    info,
    sprite: big && big.key === bigKey ? big.img : undefined,
    labels: { nature: tr('Nature', 'Nature'), ability: tr('Talent', 'Ability'), item: tr('Objet', 'Item'), moves: tr('Capacités', 'Moves') },
    message,
    buttons
  })
  if (sorting !== null) {
    const rows = [
      ...SORTS().map(([key, label]) => ({ label, run: () => (setSorting(null), p.sort(key)) })),
      { label: `${tr('Toutes les boîtes', 'All Boxes')} : ${p.sortAll ? tr('oui', 'yes') : tr('non', 'no')}`, run: p.toggleAll },
      { label: tr('Retour', 'Back'), run: () => setSorting(null) }
    ]
    return <UnysView scene={unysList(kit, kit.frame, kit.cursor, base, rows.map((r) => r.label), sorting)} labels={rows.map((r) => r.label)} onPick={(i) => rows[i]?.run()} onClose={() => setSorting(null)} />
  }
  const n = BOX_SIZE + PARTY_MAX
  const done = (): void => {
    if (name?.trim()) p.rename(name)
    setName(null)
  }
  const zones: (() => void)[] = [
    ...Array.from({ length: BOX_SIZE }, (_, i) => () => p.clickSlot(i)),
    ...Array.from({ length: PARTY_MAX }, (_, i) => () => p.clickParty(i)),
    () => p.show(-1),
    () => setName(view.names[view.current]),
    () => p.show(1),
    ...p.actions.map((a) => a.run),
    () => setSorting(0),
    p.onClose
  ]
  return (
    <>
      <UnysView
        scene={base}
        // glisser-déposer : la case de départ est choisie, la case d'arrivée cliquée
        drag={(i) => (i < n && mons[i] ? { type: 'text/plain', data: String(i) } : null)}
        onDrop={(to, from) => {
          const a = Number(from)
          if (to < n && a !== to && mons[a]) p.drop(a < BOX_SIZE ? { zone: 'box', i: a } : { zone: 'party', i: a - BOX_SIZE }, to < BOX_SIZE ? { zone: 'box', i: to } : { zone: 'party', i: to - BOX_SIZE })
        }}
        labels={zones.map((_, i) => (i < n ? (mons[i]?.name ?? `${i + 1}`) : (buttons[i - n - 3] ?? '')))} onPick={(i) => zones[i]?.()} onClose={p.onClose} />
      {name !== null && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60">
          <input
            autoFocus
            maxLength={8}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={done}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') done()
              else if (e.key === 'Escape') setName(null)
            }}
            className="w-40 rounded-lg bg-slate-800 px-3 py-1 text-xl text-white outline-none"
          />
        </div>
      )}
    </>
  )
}

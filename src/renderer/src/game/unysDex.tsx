// {#Dex} de Blanc 2 et sa liste des habitats : DexScreen garde les données et le clavier.
import { useEffect, useState } from 'react'
import { unysDexScene, unysHabitatScene, UNYS_DEX_ROWS, UNYS_DEX_SPRITE } from '@shared/unysDexScene'
import type { UnysHabitat } from '@shared/unysHabitat'
import type { UnysDexEntry, UnysDexOrderKey } from '@shared/unysDexData'
import { unysList } from '@shared/unysMenus'
import { withWords } from '@shared/lang/words'
import { tr } from '@shared/lang/tr'
import type { Img } from '@shared/dsImg'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

export interface UnysDexProps {
  kit: UnysSkinKit
  list: number[]
  pos: number // place (1 à la longueur) dans la liste
  setPos: (p: number) => void
  noOf: (p: number) => string
  nameOf: (n: number) => string | null
  seen: Set<number>
  caught: Set<number>
  info: { category: string; height: number; weight: number; text: string }[] | null
  sprite: string | null
  sort: () => void // ouvre la liste des tris
  sorting: { rows: { label: string; run: () => void }[]; close: () => void } | null
  counts: string
  onClose: () => void
}

const icons = new Map<number, Promise<string | null>>()
const iconOf = (n: number): Promise<string | null> => {
  let p = icons.get(n)
  if (!p) icons.set(n, (p = window.api.getMonIcon(n, 0).catch(() => null)))
  return p
}

/** Icônes (32x32) des espèces demandées. */
function useIcons(nums: number[]): (Img | undefined)[] {
  const [urls, setUrls] = useState<Record<number, string>>({})
  const key = nums.join()
  useEffect(() => {
    for (const n of nums) if (n) void iconOf(n).then((u) => u && setUrls((o) => (o[n] ? o : { ...o, [n]: u })))
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useImages(nums.map((n) => urls[n]))
  return sheets.map((s) => (s ? { width: 32, height: 32, rgba: s.rgba.subarray(0, 32 * 32 * 4) } : undefined))
}

const KINDS = (): string[] => [tr('Hautes herbes', 'Tall grass'), tr('Eau', 'Water'), tr('Pêche', 'Fishing')]

export default function UnysDex(p: UnysDexProps) {
  const [habitats, setHabitats] = useState<UnysHabitat[]>([])
  const [at, setAt] = useState<number | null>(null) // lieu de la liste des habitats ; null : le {#Dex}
  const [kind, setKind] = useState(0)
  const [entry, setEntry] = useState<{ key: string; data: UnysDexEntry } | null>(null)
  const [area, setAreaPage] = useState(false) // page des zones
  const [form, setForm] = useState(0)
  const chosen = p.list[p.pos - 1] ?? 1
  useEffect(() => setForm(0), [chosen])
  useEffect(() => {
    const key = `${chosen}-${form}`
    void window.api.unysDexEntry(chosen, form).then((data) => data && setEntry({ key, data }), () => null)
  }, [chosen, form])
  const extra = p.seen.has(chosen) && entry?.key === `${chosen}-${form}` ? entry.data : undefined
  const [foot, map] = useImages([p.caught.has(chosen) ? extra?.footprint : null, extra?.area])
  const [formUrl, setFormUrl] = useState<string | null>(null)
  useEffect(() => {
    setFormUrl(null)
    if (form) void window.api.getBattleSprites(chosen, false, { form }).then((r) => setFormUrl(r.front))
  }, [chosen, form])
  useEffect(() => {
    void window.api.unysHabitats().then(setHabitats, () => null)
  }, [])
  const first = Math.max(0, Math.min(p.pos - 3, p.list.length - UNYS_DEX_ROWS))
  const shown = p.list.slice(first, first + UNYS_DEX_ROWS)
  const place = at === null ? undefined : habitats[at]
  const group = place && (place.kinds.find((k) => k.kind === kind) ?? place.kinds[0])
  const nums = place ? (group?.species ?? []).slice(0, 30) : shown.map((n) => (p.seen.has(n) ? n : 0))
  const small = useIcons(nums)
  const [region] = useImages([habitats[0]?.map])

  if (place && group && region) {
    const turn = (d: number): void => setAt((a) => ((a ?? 0) + d + habitats.length) % habitats.length)
    const all = group.species
    const scene = unysHabitatScene(p.kit, p.kit.art.more, {
      place: place.place,
      map: region,
      at: place,
      page: `${at! + 1}/${habitats.length}`,
      kind: KINDS()[group.kind],
      species: nums.map((n, i) => ({ icon: small[i], seen: p.seen.has(n) || p.caught.has(n), caught: p.caught.has(n) })),
      lines: [`${tr('Vus', 'Seen')} : ${all.filter((n) => p.seen.has(n)).length}/${all.length}`, `${tr('Capturés', 'Caught')} : ${all.filter((n) => p.caught.has(n)).length}/${all.length}`],
      buttons: [...place.kinds.map((k) => KINDS()[k.kind]), withWords('{#Dex}')]
    })
    const zones = [() => turn(-1), () => turn(1), ...place.kinds.map((k) => () => setKind(k.kind)), () => setAt(null), p.onClose]
    return <UnysView scene={scene} labels={[tr('Précédent', 'Previous'), tr('Suivant', 'Next'), ...place.kinds.map((k) => KINDS()[k.kind]), '{#Dex}', tr('Fermer', 'Close')].map(withWords)} onPick={(i) => zones[i]?.()} onClose={() => setAt(null)} />
  }

  const sel = chosen
  const fiche = p.caught.has(sel) ? p.info?.[sel] : undefined
  const forms = extra?.forms ?? 1
  const actions: { label: string; run: () => void }[] = [
    { label: area ? tr('Infos', 'Info') : tr('Zone', 'Area'), run: () => setAreaPage((v) => !v) },
    ...(forms > 1 ? [{ label: `${tr('Forme', 'Form')} ${form + 1}/${forms}`, run: () => setForm((f) => (f + 1) % forms) }] : []),
    { label: tr('Tri', 'Sort'), run: p.sort },
    ...(habitats.length ? [{ label: tr('Habitats', 'Habitats'), run: () => setAt(0) }] : [])
  ]
  const scene = unysDexScene(p.kit, p.kit.art.more, {
    rows: shown.map((n, i) => ({ no: p.noOf(first + i + 1), name: p.nameOf(n) ?? '----------', caught: p.caught.has(n), icon: p.seen.has(n) ? small[i] : undefined })),
    sel: p.pos - 1 - first,
    info: {
      no: p.noOf(p.pos),
      name: p.nameOf(sel) ?? '??????????',
      category: fiche?.category ?? '?????',
      heightLabel: tr('Taille', 'Height'),
      weightLabel: tr('Poids', 'Weight'),
      height: fiche ? `${(fiche.height / 10).toFixed(1).replace('.', ',')} m` : '??? m',
      weight: fiche ? `${(fiche.weight / 10).toFixed(1).replace('.', ',')} kg` : '??? kg',
      text: fiche?.text ?? '',
      types: p.caught.has(sel) ? (extra?.types ?? []) : [],
      footprint: foot ?? undefined,
      area: area && map ? { map, title: p.nameOf(sel) ?? '?????', places: extra?.places.join(', ') || tr('Zone inconnue', 'Area unknown') } : undefined
    },
    counts: p.counts,
    buttons: actions.map((a) => a.label)
  })
  if (p.sorting) {
    const rows = [...p.sorting.rows, { label: tr('Retour', 'Back'), run: p.sorting.close }]
    return <UnysView scene={unysList(p.kit, p.kit.frame, p.kit.cursor, scene, rows.map((r) => r.label), 0, 512)} labels={rows.map((r) => r.label)} onPick={(i) => rows[i]?.run()} onClose={p.sorting.close} />
  }
  const url = form ? formUrl : p.sprite
  const zones = [...Array.from({ length: UNYS_DEX_ROWS }, (_, i) => () => p.setPos(first + i + 1)), ...actions.map((a) => a.run), p.onClose]
  return (
    <div className="contents" onWheel={(e) => p.setPos(Math.min(p.list.length, Math.max(1, p.pos + (e.deltaY > 0 ? 1 : -1))))}>
      <UnysView
        scene={scene}
        labels={[...shown.map((n) => p.nameOf(n) ?? '?'), ...Array(UNYS_DEX_ROWS - shown.length).fill(''), ...actions.map((a) => a.label), tr('Fermer', 'Close')]}
        onPick={(i) => zones[i]?.()}
        onClose={p.onClose}
        overlay={url && !area ? { ...UNYS_DEX_SPRITE, node: <img src={url} alt="" className="h-full w-full object-contain" style={{ imageRendering: 'pixelated' }} /> } : undefined}
      />
    </div>
  )
}

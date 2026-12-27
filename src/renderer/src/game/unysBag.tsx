// Sac de Blanc 2 : BagScreen garde les données et le clavier ; ici, les écrans dessinés avec les images de la ROM.
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { TeamMonView } from '@shared/team'
import { unysList, unysPartyScene } from '@shared/unysMenus'
import { UNYS_BAG_BUTTONS, unysBagScene } from '@shared/unysBagScene'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

export interface UnysBagProps {
  kit: UnysSkinKit
  pockets: string[]
  pocket: number
  fixed: boolean // poche imposée
  turnPocket: (d: number) => void
  items: { id: string; num: number; name: string; count: number; desc?: string; usable: boolean; compat?: string[] }[]
  sel: number
  bar: (string | null)[]
  msg: string
  team: TeamMonView[]
  target: number | null
  giving: boolean
  forget: string[] | null
  forgetSel: number
  verb: string
  compatLabel: Record<string, string>
  pickItem: (i: number) => void
  use: () => void
  give: () => void
  pickTarget: (i: number) => void
  forgetPick: (i: number) => void
  cancel: () => void // revient d'un pas (liste d'oublis, choix de cible, puis fermeture)
  choose?: () => void
}

/** Image du sac pour chaque poche d'ici : le jeu range les {#Ball}s avec les objets. */
const TABS = [0, 1, 0, 2, 3, 4]

const icons = new Map<number, Promise<string | null>>()
const iconOf = (n: number): Promise<string | null> => {
  let p = icons.get(n)
  if (!p) icons.set(n, (p = window.api.getItemIcon(n).catch(() => null)))
  return p
}

export default function UnysBag(p: UnysBagProps) {
  const { kit } = p
  const cur = p.items[p.sel]
  const [url, setUrl] = useState<Record<number, string>>({})
  useEffect(() => {
    if (cur) void iconOf(cur.num).then((u) => u && setUrl((o) => ({ ...o, [cur.num]: u })))
  }, [cur?.num]) // eslint-disable-line react-hooks/exhaustive-deps
  const [icon] = useImages([cur ? url[cur.num] : null])
  const [menu, setMenu] = useState<number | null>(null) // liste d'actions de l'objet choisi (second clic)
  useEffect(() => setMenu(null), [p.pocket, p.sel, p.target])

  if (p.target !== null) {
    const list = p.team.map((m, i) => ({
      name: m.name,
      level: m.level,
      hp: m.hp,
      max: m.stats.hp,
      gender: m.gender,
      egg: m.egg,
      status: m.status,
      note: !p.giving && cur?.compat?.[i] ? p.compatLabel[cur.compat[i]] : undefined
    }))
    let scene = unysPartyScene(kit, list, p.target, null, p.msg || (p.giving ? tr(`Donner à quel {#Mon} ?`, 'Give to which {#Mon}?') : tr('Sur quel {#Mon} ?', 'Use on which {#Mon}?')))
    if (p.forget) scene = unysList(kit, kit.frame, kit.cursor, scene, p.forget.map((m) => `${p.verb} ${m}`), p.forgetSel)
    else scene = { img: scene.img, boxes: [...scene.boxes, { x: 208, y: 172, w: 48, h: 20 }] }
    return (
      <UnysView
        scene={scene}
        labels={p.forget ?? [...p.team.map((m) => m.name), '', '', '', '', '', ''].slice(0, 6).concat(tr('Retour', 'Back'))}
        onPick={(i) => (p.forget ? p.forgetPick(i) : i === 6 ? p.cancel() : p.pickTarget(i))}
        onClose={p.cancel}
      />
    )
  }

  const hot = (id: string): string => {
    const at = p.bar.indexOf(id)
    return at >= 0 ? ` [${(at + 1) % 10}]` : ''
  }
  const base = unysBagScene(kit, {
    pocket: p.pockets[p.pocket],
    tab: TABS[p.pocket] ?? 0,
    items: p.items.map((it) => ({ name: it.name + hot(it.id), count: it.count })),
    sel: p.sel,
    icon: icon ?? undefined,
    desc: cur?.desc ?? (p.items.length ? '' : tr('Cette poche est vide.', 'This pocket is empty.')),
    message: p.msg,
    arrows: !p.fixed
  })
  const actions = !cur
    ? []
    : [
        ...(cur.usable ? [{ label: tr('Utiliser', 'Use'), run: p.use }] : []),
        ...(p.team.length ? [{ label: tr('Donner', 'Give'), run: p.give }] : [])
      ]
  const b = UNYS_BAG_BUTTONS
  const button = (x: number, run: () => void, label: string) => ({ box: { x, y: 168, w: 24, h: 24 }, run, label })
  const n = p.items.length
  const zones = [
    ...p.items.map((it, i) => ({
      box: base.boxes[i] ?? null,
      // clic sur la ligne déjà choisie : ce qu'on peut en faire
      run: (): void => (i !== p.sel ? p.pickItem(i) : p.choose ? p.choose() : actions.length ? setMenu(0) : undefined),
      label: it.name
    })),
    ...(p.fixed ? [] : [button(b.left, () => p.turnPocket(-1), tr('Poche précédente', 'Previous pocket')), button(b.right, () => p.turnPocket(1), tr('Poche suivante', 'Next pocket'))]),
    button(b.close, p.cancel, tr('Fermer', 'Close')),
    button(b.back, p.cancel, tr('Retour', 'Back'))
  ]
  if (menu !== null) {
    const rows = [...actions, { label: tr('Retour', 'Back'), run: () => setMenu(null) }]
    return (
      <UnysView
        scene={unysList(kit, kit.frame, kit.cursor, base, rows.map((r) => r.label), menu)}
        labels={rows.map((r) => r.label)}
        onPick={(i) => (setMenu(null), rows[i]?.run())}
        onClose={() => setMenu(null)}
      />
    )
  }
  return (
    <div className="contents" onWheel={(e) => n && p.pickItem(Math.min(n - 1, Math.max(0, p.sel + (e.deltaY > 0 ? 1 : -1))))}>
      <UnysView scene={{ img: base.img, boxes: zones.map((z) => z.box) }} labels={zones.map((z) => z.label)} onPick={(i) => zones[i]?.run()} onClose={p.cancel} />
    </div>
  )
}

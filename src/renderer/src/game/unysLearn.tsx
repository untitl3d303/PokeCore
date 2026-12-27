// Apprendre ou réapprendre une attaque à Unys : MoveLearnPanel garde les données et le clavier.
import { unysLearnScene } from '@shared/unysLearnScene'
import { unysList } from '@shared/unysMenus'
import type { MoveLearnMove } from '@shared/moveLearn'
import { tr } from '@shared/lang/tr'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

interface Props {
  kit: UnysSkinKit
  title: string
  asking: MoveLearnMove | null // attaque à apprendre : on choisit celle à oublier
  known: MoveLearnMove[]
  options: { label: string; run: () => void }[] // attaques connues puis « ne pas apprendre », ou liste à réapprendre
  cursor: number
  onClose: () => void
}

export default function UnysLearn({ kit, title, asking, known, options, cursor, onClose }: Props) {
  const add = asking ?? known[0]
  const full = (m: MoveLearnMove): MoveLearnMove & { desc?: string } => ({ ...m, desc: m.num === undefined ? undefined : kit.art.moveDescs[m.num] })
  const scene = unysLearnScene(kit, {
    title,
    known: known.map(full),
    added: add ? full(add) : { name: '', type: '', power: 0, pp: 0 },
    sel: asking ? (cursor >= known.length ? 4 : cursor) : -1,
    labels: { category: tr('Catégorie', 'Category'), power: tr('Puissance', 'Power'), accuracy: tr('Précision', 'Accuracy') }
  })
  if (asking) {
    // la plaque 4 (nouvelle) vaut « ne pas apprendre »
    const run = (i: number): void => options[i === 4 ? options.length - 1 : i]?.run()
    return (
      <div data-menu-lock className="fixed inset-0 z-[90]">
        <UnysView scene={scene} labels={[0, 1, 2, 3, 4].map((i) => options[i === 4 ? options.length - 1 : i]?.label ?? '')} onPick={run} />
      </div>
    )
  }
  const rows = options.length ? options : [{ label: tr('Retour', 'Back'), run: onClose }]
  const all = [...rows, ...(options.length ? [{ label: tr('Retour', 'Back'), run: onClose }] : [])]
  return (
    <div data-menu-lock className="fixed inset-0 z-[90]">
      <UnysView scene={unysList(kit, kit.frame, kit.cursor, scene, all.map((o) => o.label), cursor, 512)} labels={all.map((o) => o.label)} onPick={(i) => all[i]?.run()} onClose={onClose} />
    </div>
  )
}

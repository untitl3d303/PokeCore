// Le menu de l'écran du bas de Blanc 2 : Échap l'ouvre sur la carte (Options y mène aux paramètres).
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { unysMenuScene } from '@shared/unysMenus'
import { isBackKey, isPaused } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { isDialogOpen } from './dialogBus'
import UnysView from './unysView'
import { useUnysKit } from './unysKit'

export interface UnysMenuActions {
  team: () => void
  dex?: () => void
  bag: () => void
  card: () => void
  save: () => void
  options: () => void
}

export default function UnysFieldMenu({ free, player, actions }: { free: boolean; player: string; actions: UnysMenuActions }) {
  const kit = useUnysKit()
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const labels = [tr('{#Mon}', '{#Mon}'), tr('{#Dex}', '{#Dex}'), tr('Sac', 'Bag'), player, tr('Sauver', 'Save'), tr('Options', 'Options')]
  const runs = [actions.team, actions.dex, actions.bag, actions.card, actions.save, actions.options]
  const pick = (i: number): void => {
    setSel(i % 7)
    if (i < 6 && !runs[i]) return
    setOpen(false)
    if (i < 6) runs[i]!()
  }

  useEffect(() => {
    if (!kit || !free) return
    const onKey = (e: KeyboardEvent): void => {
      if (!open) {
        if (e.key !== 'Escape' || isDialogOpen() || isPaused()) return
        e.stopImmediatePropagation()
        setOpen(true)
        return
      }
      e.preventDefault()
      e.stopImmediatePropagation()
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) setOpen(false)
      else if (isConfirmKey(e.keyCode)) pick(sel)
      else if (dir === 'left' || dir === 'right') setSel(sel === 6 ? sel : sel ^ 1)
      else if (dir) setSel(sel === 6 ? (dir === 'up' ? 4 : 0) : dir === 'down' ? Math.min(6, sel + 2) : sel < 2 ? 6 : sel - 2)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (!kit || !open || !free) return null
  const scene = unysMenuScene(kit, labels, tr('Retour', 'Back'), sel)
  return <UnysView scene={scene} labels={[...labels, tr('Retour', 'Back')]} onPick={pick} onClose={() => setOpen(false)} />
}

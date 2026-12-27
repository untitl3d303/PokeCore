import { useEffect, useState } from 'react'
import { learnConfirmScene, learnScene } from '@shared/dsSheet'
import type { DsMenuSkin, DsMon } from '@shared/dsMenus'
import type { LearnPrompt } from '@shared/battle'
import type { Img } from '@shared/dsImg'
import DsScreen, { useDsKeys } from './DsScreen'
import DsMoveEffects from './DsMoveEffects'
import { moveOn } from '@shared/dsMenus'
import { audio } from '../audio'
import { loadImage } from './gameText'

// Cinquième attaque en plein combat : les écrans de la console (liste des cinq, fiche, « oublier »).
export default function DsLearnMenu({ skin, learn, onAnswer }: { skin: DsMenuSkin; learn: NonNullable<LearnPrompt['ds']>; onAnswer: (forget: number) => void }) {
  const [at, setAt] = useState<number | null>(null) // fiche ouverte
  const [cursor, setCursor] = useState(0)
  const [icon, setIcon] = useState<Img | undefined>()
  useEffect(() => {
    let alive = true
    void (window.api as unknown as { getDsMonIcon?: (n: number) => Promise<string | null> })
      .getDsMonIcon?.(learn.dexNum)
      .then(async (url) => {
        if (!url) return
        const el = await loadImage(url)
        const c = document.createElement('canvas')
        c.width = c.height = 32
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(el, 0, 0)
        if (alive) setIcon({ width: 32, height: 32, rgba: new Uint8Array(g.getImageData(0, 0, 32, 32).data.buffer) })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [learn.dexNum])
  const mon = { name: learn.name, gender: learn.gender, level: learn.level, icon } as DsMon
  const names = learn.sheet.moves.map((v) => skin.menus.sheet!.moveNames[v.num] ?? '')
  const scene = at === null ? learnScene(skin, mon, learn.sheet, cursor) : learnConfirmScene(skin, mon, learn.sheet, at, cursor)
  const back = (): void => {
    setCursor(at ?? 0)
    setAt(null)
  }
  const pick = (i: number): void => {
    if (at === null) {
      if (i >= names.length) return onAnswer(-1)
      setAt(i)
      setCursor(0)
    } else if (i === 0) onAnswer(at < 4 ? at : -1)
    else back()
  }
  const words = skin.menus.sheet!.words
  const labels = at === null ? [...names, 'RETOUR'] : [words[58] ?? '', 'RETOUR']
  useDsKeys({
    dir: (d) => {
      const next = moveOn(scene.boxes, cursor, d)
      if (next !== cursor) audio.se('select')
      setCursor(next)
    },
    confirm: () => pick(cursor),
    // sur la liste : ne pas apprendre ; sur la fiche : revenir à la liste
    back: () => (at === null ? onAnswer(-1) : back())
  })
  return (
    <>
      <DsScreen scene={scene} labels={labels} onHover={setCursor} onPick={pick} />
      <DsMoveEffects move={learn.sheet.moves[at ?? cursor]?.num} />
    </>
  )
}

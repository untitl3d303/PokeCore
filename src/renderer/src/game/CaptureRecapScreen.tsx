// Après une capture : la page du {#Dex} si l'espèce est nouvelle, puis la fiche du monstre attrapé.
import { useEffect, useRef, useState } from 'react'
import type { CaptureRecap } from '@shared/captureRecap'
import { tr } from '@shared/lang/tr'
import DexScreen from './DexScreen'
import { PcSummary, PC_BTN } from './PcWide'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'

export default function CaptureRecapScreen({ recap, onDone }: { recap: CaptureRecap; onDone: () => void }) {
  const [dex, setDex] = useState(recap.newSpecies)
  const next = (): void => (dex ? setDex(false) : onDone())
  const openedAt = useRef(0)
  useEffect(() => {
    openedAt.current = performance.now()
  }, [dex])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Tab') return // détail des attaques (fiche)
      e.preventDefault()
      e.stopPropagation()
      // un appui maintenu depuis le combat ne doit pas sauter l'écran
      if (e.repeat || performance.now() - openedAt.current < 400) return
      if (isConfirmKey(e.keyCode) || isBackKey(e)) next()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (dex)
    return (
      <div data-menu-lock data-capture-recap="dex" className="absolute inset-0 z-40">
        <DexScreen onClose={next} focus={recap.mon.dex} />
      </div>
    )
  return (
    <div data-menu-lock data-capture-recap="summary" className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 text-slate-100">
      <div className="flex h-full max-h-[660px] w-[30rem] flex-col">
        <PcSummary
          mon={recap.mon}
          tags={recap.toPc ? <div className="text-[14px] text-[var(--accent)]">{tr('Équipe pleine : envoyé au PC.', 'Party full: sent to the PC.')}</div> : undefined}
          footer={
            <button type="button" tabIndex={-1} className={PC_BTN} onClick={onDone}>
              {tr('Continuer (Entrée)', 'Continue (Enter)')}
            </button>
          }
        />
      </div>
    </div>
  )
}

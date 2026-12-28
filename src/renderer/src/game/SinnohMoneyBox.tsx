// Les boîtes de l'argent et des jetons, en haut à droite, au cadre de la ROM DS (ou du HUD moderne).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { moneyBoxImage } from '@shared/sinnohMoneyBox'
import DsCanvas from './DsCanvas'
import { useDsSocle, type DsSkin } from './dsSkin'
import { onBoxes, shownBoxes, type MoneyBox } from './sinnohBoxStore'

// même agrandissement que les autres fenêtres DS de la carte
const scale = (): { k: number; dpr: number } => {
  const dpr = window.devicePixelRatio || 1
  return { k: Math.max(1, Math.round((Math.min(768, window.innerWidth - 32) / 256) * dpr)), dpr }
}

function DsBox({ skin, box, k, dpr }: { skin: DsSkin; box: MoneyBox; k: number; dpr: number }) {
  const img = useMemo(() => moneyBoxImage(skin, box.title, box.line.replace('{DS0}', String(box.amount)), box.left, box.rows), [skin, box])
  return <DsCanvas img={img} k={k} dpr={dpr} />
}

export default function SinnohMoneyBox() {
  const boxes = useSyncExternalStore(onBoxes, shownBoxes)
  const skin = useDsSocle()
  const [size, setSize] = useState(scale)
  useEffect(() => {
    const on = (): void => setSize(scale())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  if (!boxes.length) return null
  return (
    <div className="pointer-events-none absolute right-6 top-16 z-10 flex flex-col items-end gap-2">
      {boxes.map((box, i) =>
        skin ? (
          <DsBox key={i} skin={skin} box={box} {...size} />
        ) : (
          <div key={i} className="hud-menu min-w-[11rem] p-2.5 text-lg font-semibold text-white">
            {box.title && <div className="uppercase">{box.title}</div>}
            {box.rows ? box.rows.map((r, n) => <div key={n} className="whitespace-pre">{r}</div>) : <div className="text-right">{box.line.replace('{DS0}', String(box.amount))}</div>}
          </div>
        )
      )}
    </div>
  )
}

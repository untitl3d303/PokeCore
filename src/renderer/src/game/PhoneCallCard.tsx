// Appel téléphonique : le portrait et le nom du correspondant, au-dessus de la boîte de dialogue à gauche.
import { useMemo, useState } from 'react'
import { phoneCard } from '@shared/johtoPhone'
import { DS_DIALOG } from '@shared/dsUi'
import { nearFit, snapTo } from '@shared/pixelFit'
import DsCanvas from './DsCanvas'
import { usePixelBox } from './usePixelBox'
import { usePhoneCaller } from './phoneStore'
import type { DsSkin } from './dsSkin'

export default function PhoneCallCard({ skin }: { skin: DsSkin | null | undefined }) {
  const caller = usePhoneCaller()
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  // mêmes points d'écran par pixel et même bord gauche que la boîte de dialogue
  const fit = usePixelBox(
    slot,
    (r, dpr) => {
      const k = nearFit(r.width, window.innerWidth, dpr, DS_DIALOG.box.w)
      const x = (r.width - (DS_DIALOG.box.w * k) / dpr) / 2
      return { k, x: x + snapTo(r.left + x, dpr), y: 0 }
    },
    'phone'
  )
  const img = useMemo(() => (skin && caller ? phoneCard(skin, caller) : null), [skin, caller])
  if (!caller) return null
  return (
    <div ref={setSlot} className="relative h-0 w-full">
      <div className="absolute bottom-1" style={{ left: fit?.x ?? 0 }}>
        {img && fit ? (
          <DsCanvas img={img} k={fit.k} dpr={fit.dpr} />
        ) : (
          // sans habillage DS : le nom seul
          <div className="rounded border border-white/40 bg-black/80 px-4 py-2 text-white">{caller.name}</div>
        )}
      </div>
    </div>
  )
}

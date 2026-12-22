import { useState } from 'react'
import type { TrayBall } from '@shared/battle'
import { canvas, blit } from '@shared/dsImg'
import { snapTo } from '@shared/pixelFit'
import DsCanvas from './DsCanvas'
import { useTrayPose } from './PartyTray'
import { usePixelBox } from './usePixelBox'
import { battleScale, type DsSkin } from './dsSkin'

// Résumé d'équipe des dresseurs aux images DS : la barre et six balles, mêmes glissades et sons que le résumé GBA.
const FRAME: Record<TrayBall, number> = { empty: 0, ok: 1, status: 2, fainted: 3 }

export default function DsTray({ skin, side, balls, leaving }: { skin: DsSkin; side: 'player' | 'foe'; balls: TrayBall[]; leaving: boolean }) {
  const foe = side === 'foe'
  const pose = useTrayPose(side, balls)
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(area, (r, dpr) => ({ k: battleScale(r.width, dpr), x: r.left, y: r.top }), side)
  const tray = skin.health.tray
  // barre retournée pour le joueur (elle part du bord droit)
  const bar = foe ? tray.bar : canvas(tray.bar.width, tray.bar.height)
  if (!foe)
    for (let x = 0; x < bar.width; x++)
      blit(bar, { width: 1, height: bar.height, rgba: column(tray.bar.rgba, tray.bar.width, bar.width - 1 - x, bar.height) }, x, 0)
  const u = box ? box.k / box.dpr : 0
  const place = (x: number, y: number): { position: 'absolute'; left: number; top: number } => ({
    position: 'absolute',
    left: x + snapTo(box!.x + x, box!.dpr),
    top: y + snapTo(box!.y + y, box!.dpr)
  })
  // adversaire : haut fixe (mêmes places que la maquette) ; joueur : calé en bas, comme son cadre
  const barY = (): number => (foe ? 62 * u : box!.height - 18 * u)
  return (
    <div ref={setArea} className="pointer-events-none absolute inset-0" style={{ opacity: leaving ? 0 : 1, transition: 'opacity 270ms linear' }}>
      {box && (
        <>
          <DsCanvas img={bar} k={box.k} dpr={box.dpr} style={place(foe ? -pose.bar * u : box.width - (bar.width - pose.bar) * u, barY())} />
          {balls.map((b, i) => {
            const img = (foe ? tray.foe : tray.player)[FRAME[b]]
            // la balle 0 est la plus proche du centre
            const cx = foe ? (16 + 15 * (5 - i) - pose.balls[i]) * u : box.width - (16 + 20 * (5 - i) - pose.balls[i]) * u
            const y = barY() + 2 * u - (img.height / 2) * u
            return <DsCanvas key={i} img={img} k={box.k} dpr={box.dpr} style={place(cx - (img.width / 2) * u, y)} />
          })}
        </>
      )}
    </div>
  )
}

function column(rgba: Uint8Array, width: number, x: number, height: number): Uint8Array {
  const out = new Uint8Array(height * 4)
  for (let y = 0; y < height; y++) out.set(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4), y * 4)
  return out
}

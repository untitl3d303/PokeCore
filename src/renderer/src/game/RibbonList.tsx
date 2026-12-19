// Rubans de concours (Émeraude) sur la fiche d'un monstre : image, titre et description lus dans la ROM du joueur (contestHall) ; rien si le monstre n'en a pas.
import { useEffect, useRef, useState } from 'react'
import type { ContestHallPayload, RibbonGfx } from '@shared/contestHallGfx'
import { onRomRegionChange } from './neighbors'

let hallCache: Promise<ContestHallPayload | null> | null = null
onRomRegionChange(() => (hallCache = null))
export const loadHall = (): Promise<ContestHallPayload | null> => (hallCache ??= window.api.contestHall().catch(() => null))

const GFX_ARTIST = 7
const PAL_ARTIST = 1

function Icon({ g, gfx, pal }: { g: RibbonGfx; gfx: number; pal: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const raw = Uint8Array.from(atob(g.icons), (c) => c.charCodeAt(0))
    const img = ctx.createImageData(32, 32)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const b = raw[gfx * 0x200 + ((y >> 3) * 4 + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1)] ?? 0
        const ci = x & 1 ? b >> 4 : b & 15
        if (ci === 0) continue
        const c = g.pals[pal]?.[ci] ?? 0
        img.data.set([((c & 31) * 255) / 31, (((c >> 5) & 31) * 255) / 31, (((c >> 10) & 31) * 255) / 31, 255], (y * 32 + x) * 4)
      }
    ctx.putImageData(img, 0, 0)
  }, [g, gfx, pal])
  return <canvas ref={ref} width={32} height={32} style={{ imageRendering: 'pixelated', width: 32, height: 32 }} />
}

// Un ruban par catégorie : le plus haut rang gagné (1 à 4) ; celui de l'artiste en plus
export function RibbonList({ ribbons, artist }: { ribbons?: number[]; artist?: boolean }) {
  const [hall, setHall] = useState<ContestHallPayload | null>(null)
  const has = !!ribbons?.some((r) => r > 0) || !!artist
  useEffect(() => {
    if (has) void loadHall().then(setHall)
  }, [has])
  const g = hall?.hall.ribbons
  if (!has || !g) return null
  const rows: { key: string; gfx: number; pal: number; desc: string[] }[] = []
  ribbons?.forEach((r, cat) => {
    if (r > 0) rows.push({ key: `c${cat}`, gfx: Math.min(4, r), pal: cat, desc: g.desc[1 + cat * 4 + Math.min(4, r) - 1] ?? [] })
  })
  if (artist) rows.push({ key: 'art', gfx: GFX_ARTIST, pal: PAL_ARTIST, desc: g.desc[23] ?? [] })
  return (
    <ul className="mt-2 space-y-1 text-xs text-amber-200">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-2">
          <Icon g={g} gfx={r.gfx} pal={r.pal} />
          <span className="whitespace-pre-line leading-tight">{r.desc.join('\n')}</span>
        </li>
      ))}
    </ul>
  )
}

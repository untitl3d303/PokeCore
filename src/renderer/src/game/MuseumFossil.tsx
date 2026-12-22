import type { FossilPic } from '@shared/kantoServices'

// Fossiles du musée (specials 395 / 396) : image de la ROM dans son petit cadre, placée comme sur l'écran GBA.
// Ne prend ni le clavier ni la souris : le message du script reste actif dessous.
export default function MuseumFossil({ pic }: { pic: FossilPic }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      <svg viewBox="0 0 240 160" className="h-full w-full">
        <rect x={pic.x - 4} y={pic.y - 4} width={72} height={72} rx={3} fill="#ffffff" stroke="#686868" strokeWidth={2} />
        <image href={`data:image/png;base64,${pic.png}`} x={pic.x} y={pic.y} width={64} height={64} style={{ imageRendering: 'pixelated' }} />
      </svg>
    </div>
  )
}

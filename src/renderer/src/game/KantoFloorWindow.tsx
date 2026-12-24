// Fenêtre « étage actuel » des ascenseurs de Kanto : cases et textes de la ROM, sur l'écran de 240 x 160.
export interface FloorWindow {
  title: string
  floor: string
  x: number // en cases de 8 px
  y: number
  w: number
  h: number
}

export default function KantoFloorWindow({ win }: { win: FloorWindow }) {
  const x = win.x * 8
  const y = win.y * 8
  return (
    <div className="pointer-events-none absolute inset-0 z-30">
      <svg viewBox="0 0 240 160" className="h-full w-full">
        <rect x={x - 4} y={y - 4} width={win.w * 8 + 8} height={win.h * 8 + 8} rx={3} fill="#ffffff" stroke="#686868" strokeWidth={2} />
        <text x={x} y={y + 12} fontSize={9} fill="#303030">{win.title}</text>
        <text x={x + win.w * 8} y={y + 27} fontSize={9} fill="#303030" textAnchor="end">{win.floor}</text>
      </svg>
    </div>
  )
}

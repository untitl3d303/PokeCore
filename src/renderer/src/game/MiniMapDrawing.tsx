import type { MiniMapRoads, MiniMapSpot } from '@shared/miniMap'

const MARGIN = 7.5

// Le dessin : un trait de largeur unique (contour sombre puis gris clair), puis les points des joueurs, moi au-dessus.
export default function MiniMapDrawing({ roads: map, spots, colors }: { roads: MiniMapRoads; spots: MiniMapSpot[]; colors: Record<string, string> }) {
  const { view, scale } = map
  const x = (v: number): string => ((v - view.x) * scale + MARGIN).toFixed(1)
  const y = (v: number): string => ((v - view.y) * scale + MARGIN).toFixed(1)
  const d = map.roads.map((s) => `M${x(s[0])} ${y(s[1])}L${x(s[2])} ${y(s[3])}`).join('')
  const order = [...spots].sort((a, b) => Number(a.id === 'me') - Number(b.id === 'me'))
  return (
    <svg width={view.w * scale + 2 * MARGIN} height={view.h * scale + 2 * MARGIN} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g opacity="0.72">
        <path d={d} stroke="#15181d" strokeWidth="6.5" />
        <path d={d} stroke="#c4c9d1" strokeWidth="3.5" />
      </g>
      {order.map((s) =>
        s.id === 'me' ? (
          <circle key={s.id} cx={x(s.x)} cy={y(s.y)} r="5" fill="#111" stroke="#fff" strokeWidth="2.5" />
        ) : (
          <circle key={s.id} cx={x(s.x)} cy={y(s.y)} r="4.5" fill={colors[s.id]} stroke="#000" strokeWidth="1.8" />
        )
      )}
    </svg>
  )
}

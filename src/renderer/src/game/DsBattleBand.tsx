import { useMemo, useState } from 'react'
import { snapTo } from '@shared/pixelFit'
import { BAND, composeDock, dockFit, dockOrigin, actionBox, moveBox, PANEL, type DockAction, type DockMove } from '@shared/dsDock'
import { wrapDs, type Box } from '@shared/dsImg'
import { DS_DIALOG, DS_TYPES, type DsType } from '@shared/dsUi'
import { tr } from '@shared/lang/tr'
import DsCanvas, { useArrowFrame } from './DsCanvas'
import { usePixelBox } from './usePixelBox'
import type { DsSkin } from './dsSkin'

// Bande du combat à l'habillage DS : message, menu ou attaques, dessinés par shared/dsDock.
export type DsBandProps = { skin: DsSkin; cursor?: number; onHover?: (i: number) => void; onBack?: () => void } & (
  | { kind: 'message'; text: string }
  | { kind: 'actions'; list: (DockAction & { onPick: () => void })[] }
  | { kind: 'moves'; moves: (DockMove & { onPick: () => void })[] }
)

export const dsType = (name: string): DsType => {
  const t = name.toLowerCase() as DsType
  if (DS_TYPES.includes(t)) return t
  return t === ('fairy' as string) ? 'normal' : 'mystery'
}

export default function DsBattleBand(p: DsBandProps) {
  const { skin, cursor = 0, onHover, onBack } = p
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(
    slot,
    (r, dpr) => {
      const f = dockFit(r.width, r.height, dpr)
      // centré, calé en bas : ce qui dépasse va dans les marges et sur le bas du décor
      const x = (r.width - (f.cols * f.k) / dpr) / 2
      const y = r.height - (f.rows * f.k) / dpr
      return { k: f.k, x: x + snapTo(r.left + x, dpr), y: y + snapTo(r.top + y, dpr) }
    },
    'ds'
  )
  const { cols, rows } = box ? dockFit(box.width, box.height, box.dpr) : { cols: BAND.w, rows: BAND.h }
  const text = p.kind === 'message' ? p.text : ''
  const arrow = useArrowFrame(text !== '')
  const lines = useMemo(() => (text ? wrapDs(skin.fonts.message, text, DS_DIALOG.textWidth).slice(-2) : []), [skin, text])
  const img = useMemo(
    () =>
      composeDock(
        skin,
        cols,
        rows,
        p.kind === 'message'
          ? { kind: 'message', lines, arrow }
          : p.kind === 'actions'
            ? { kind: 'actions', list: p.list, selected: cursor }
            : { kind: 'moves', moves: [0, 1, 2, 3].map((i) => p.moves[i] ?? null), selected: cursor, back: tr('RETOUR', 'BACK') }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skin, cols, rows, p.kind, lines, arrow, cursor, JSON.stringify(p.kind === 'actions' ? p.list : p.kind === 'moves' ? p.moves : null)]
  )
  const origin = dockOrigin({ width: cols, height: rows })
  const hit = (b: Box, label: string, i: number, onPick: () => void, disabled?: boolean): React.JSX.Element => (
    <button
      key={label + i}
      type="button"
      tabIndex={-1}
      aria-label={label}
      disabled={disabled}
      className="absolute cursor-pointer bg-transparent disabled:cursor-default"
      style={{
        left: `${((origin.x + b.x) / cols) * 100}%`,
        top: `${((origin.y + b.y) / rows) * 100}%`,
        width: `${(b.w / cols) * 100}%`,
        height: `${(b.h / rows) * 100}%`
      }}
      onMouseEnter={() => i >= 0 && onHover?.(i)}
      onClick={(e) => {
        e.currentTarget.blur()
        onPick()
      }}
    />
  )
  return (
    <div ref={setSlot} className="relative h-full w-full">
      {box && (
        <div className="absolute" style={{ left: box.x, top: box.y, width: (cols * box.k) / box.dpr, height: (rows * box.k) / box.dpr }}>
          <DsCanvas img={img} k={box.k} dpr={box.dpr} />
          {p.kind === 'actions' && p.list.slice(0, 4).map((a, i) => hit(actionBox(i), a.text, i, a.onPick, a.disabled))}
          {p.kind === 'moves' && p.moves.slice(0, 4).map((m, i) => hit(moveBox(i), m.name, i, m.onPick, m.disabled))}
          {p.kind === 'moves' && onBack && hit(PANEL.back, tr('RETOUR', 'BACK'), -1, onBack)}
        </div>
      )}
    </div>
  )
}

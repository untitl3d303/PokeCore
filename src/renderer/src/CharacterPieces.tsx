import { useEffect, useRef } from 'react'
import { CLOTH_COLORS, HAIR_COLORS, LF, PIECE_NONE, SKIN_COLORS, pieceOf, type Look, type PieceLists } from '@shared/avatar'
import { FRAME_W, type Slot } from '@shared/avatarRom'
import { lookCanvas } from './game/avatarTexture'
import { tr } from '@shared/lang/tr'

// Une seule page, sans onglets : une rangée par pièce (Corps, Coiffure, Chapeau). Chaque rangée montre le choix actuel
// au milieu et ses voisins de chaque côté, tous sur mon personnage : on compare d'un coup d'oeil, flèches ou molette pour défiler.
interface Row {
  slot: Slot
  fr: string
  en: string
  field: number
  none: boolean
  rows: [number, number] // lignes de l'image montrées dans la vignette
  colors: { fr: string; en: string; field: number; list: number[] }[]
}
const ROWS: Row[] = [
  {
    slot: 'body', fr: 'Corps', en: 'Body', field: LF.body, none: false, rows: [8, 32],
    colors: [
      { fr: 'Teint', en: 'Skin', field: LF.skin, list: SKIN_COLORS },
      { fr: 'Haut', en: 'Top', field: LF.topColor, list: CLOTH_COLORS },
      { fr: 'Bas', en: 'Bottom', field: LF.bottomColor, list: CLOTH_COLORS },
    ],
  },
  { slot: 'hair', fr: 'Coiffure', en: 'Hair', field: LF.hair, none: false, rows: [8, 26], colors: [{ fr: 'Couleur', en: 'Color', field: LF.hairColor, list: HAIR_COLORS }] },
  { slot: 'hat', fr: 'Chapeau', en: 'Hat', field: LF.hat, none: true, rows: [8, 26], colors: [{ fr: 'Couleur', en: 'Color', field: LF.hatColor, list: CLOTH_COLORS }] },
]
const SIDE = 3 // vignettes de chaque côté du choix actuel
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`

// Pastilles de couleur ; la première (barrée) = couleur d'origine de la ROM.
export function Swatches({ label, colors, value, onPick }: { label: string; colors: number[]; value: number; onPick: (i: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-16 shrink-0 text-xs text-slate-400">{label}</span>
      <div className="flex flex-wrap gap-1">
        {colors.map((c, i) => (
          <button
            key={c}
            type="button"
            tabIndex={-1}
            title={c < 0 ? tr("Couleur d'origine", 'Original color') : undefined}
            onClick={() => onPick(i)}
            className={`h-5 w-5 rounded-full border-2 text-[10px] leading-none text-slate-300 ${i === value ? 'border-[var(--accent)]' : 'border-slate-600'}`}
            style={{ background: c < 0 ? '#1e293b' : hex(c) }}
          >
            {c < 0 ? '∅' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}

// Vignette : image de face de mon personnage avec cette pièce, recadrée sur la zone de la pièce.
function PieceThumb({ look, rows, on, label, scale, onPick }: { look: Look; rows: [number, number]; on: boolean; label?: string; scale: number; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const h = rows[1] - rows[0]
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    const sheet = lookCanvas(look, 1)
    if (!c || !ctx || !sheet) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(sheet, 0, rows[0], FRAME_W, h, 0, 0, c.width, c.height)
  }, [look, rows, h])
  return (
    <button type="button" tabIndex={-1} title={label} onClick={onPick} className={`relative rounded-lg border-2 bg-slate-800 p-0.5 ${on ? 'border-[var(--accent)]' : 'border-transparent hover:border-slate-500'}`}>
      <canvas ref={ref} width={FRAME_W * scale} height={h * scale} style={{ imageRendering: 'pixelated', display: 'block' }} />
      {label && <span className="absolute inset-x-0 bottom-0 rounded-b bg-slate-950/80 text-[9px] leading-tight text-slate-300">{label}</span>}
    </button>
  )
}

function PieceRow({ row, look, ids, onSet }: { row: Row; look: Look; ids: number[]; onSet: (field: number, v: number) => void }) {
  const cur = look[row.field]
  const all = [...(row.none ? [PIECE_NONE] : []), ...ids.map(pieceOf)]
  const values = all.includes(cur) ? all : [cur, ...all]
  const n = values.length
  const i = Math.max(0, values.indexOf(cur))
  const go = (d: number): void => onSet(row.field, values[(((i + d) % n) + n) % n])
  const lastWheel = useRef(0)
  const wheel = (e: React.WheelEvent): void => {
    const now = performance.now()
    if (now - lastWheel.current < 120) return // pavé tactile : un cran à la fois
    lastWheel.current = now
    go(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1)
  }
  const shown = n <= SIDE * 2 + 1 ? values.map((_, k) => k - i) : Array.from({ length: SIDE * 2 + 1 }, (_, k) => k - SIDE)
  const withPiece = (v: number): Look => {
    const l = look.slice()
    l[row.field] = v
    if (row.slot === 'hair') l[LF.hat] = PIECE_NONE // coiffure montrée sans chapeau, sinon on ne la voit pas
    return l
  }
  const arrow = 'h-8 w-8 shrink-0 rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700'
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-slate-950/40 p-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-200">{tr(row.fr, row.en)}</span>
        <span className="text-xs text-slate-500">{i + 1} / {n}</span>
      </div>
      <div className="flex items-center gap-1" onWheel={wheel}>
        <button type="button" tabIndex={-1} className={arrow} onClick={() => go(-1)}>◀</button>
        <div className="flex flex-1 items-end justify-center gap-1">
          {shown.map((d) => {
            const v = values[(((i + d) % n) + n) % n]
            return (
              <PieceThumb key={d} look={withPiece(v)} rows={row.rows} on={d === 0} scale={d === 0 ? 3 : 2} label={v === PIECE_NONE ? tr('Aucun', 'None') : undefined} onPick={() => go(d)} />
            )
          })}
        </div>
        <button type="button" tabIndex={-1} className={arrow} onClick={() => go(1)}>▶</button>
      </div>
      {row.colors.map((c) => (
        <Swatches key={c.field} label={tr(c.fr, c.en)} colors={c.list} value={look[c.field]} onPick={(k) => onSet(c.field, k)} />
      ))}
    </div>
  )
}

export function PieceRows({ look, lists, onSet }: { look: Look; lists: PieceLists; onSet: (field: number, v: number) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {ROWS.map((r) => (
        <PieceRow key={r.slot} row={r} look={look} ids={lists[r.slot]} onSet={onSet} />
      ))}
    </div>
  )
}

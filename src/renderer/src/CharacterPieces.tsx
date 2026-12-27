import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { poseFrame } from '@shared/gait'
import type { Direction } from '@shared/maps'
import { HAIRS, SKINS, type Skin } from '@shared/skin/skins'
import { drawSheet, headOnly, TOP, twoParts, type Wardrobe } from '@shared/skin/wardrobe'
import { viewUrl } from './game/avatarTexture'

// Morceaux de l'écran « Mon personnage » : aperçu qui marche, grilles de têtes et de corps, couleurs montrées sur la tête.

const DIRS: { dir: Direction; fr: string; en: string }[] = [
  { dir: 'down', fr: 'Face', en: 'Front' },
  { dir: 'up', fr: 'Dos', en: 'Back' },
  { dir: 'left', fr: 'Côté', en: 'Side' }
]
const BIG = 7

/** Mon personnage en grand, qui marche sur place dans la direction choisie. */
export function WalkPreview({ w, skin }: { w: Wardrobe; skin: Skin }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [dir, setDir] = useState<Direction>('down')
  const key = skin.join()
  const sheet = useMemo(() => {
    const s = drawSheet(w, key.split(',').map(Number) as Skin)
    if (!s) return null
    const c = document.createElement('canvas')
    c.width = s.width
    c.height = s.height
    c.getContext('2d')!.putImageData(new ImageData(s.data as Uint8ClampedArray<ArrayBuffer>, s.width, s.height), 0, 0)
    return { c, fw: s.width / s.frames, h: s.height }
  }, [w, key])
  useEffect(() => {
    let tick = 0
    const draw = (): void => {
      const ctx = ref.current?.getContext('2d')
      if (!ctx || !sheet) return
      const f = poseFrame(9, dir, tick % 2 ? null : ((tick >> 1) % 2 ? 1 : 0))
      ctx.clearRect(0, 0, 32, 32)
      ctx.drawImage(sheet.c, f * sheet.fw, 0, sheet.fw, sheet.h, (32 - sheet.fw) >> 1, 32 - sheet.h, sheet.fw, sheet.h)
      tick++
    }
    draw()
    const id = setInterval(draw, 220)
    return () => clearInterval(id)
  }, [sheet, dir])
  return (
    <>
      <div className="sk-big"><canvas ref={ref} width={32} height={32} style={{ width: 32 * BIG, height: 32 * BIG }} /></div>
      <div className="sk-dirs">
        {DIRS.map((d) => (
          <button key={d.dir} type="button" tabIndex={-1} className={dir === d.dir ? 'on' : ''} onClick={() => setDir(d.dir)}>{tr(d.fr, d.en)}</button>
        ))}
      </div>
    </>
  )
}

/** Grille : le choix actuel est amené à l'écran quand on change de jeu. */
function Grid({ w, tall, on, children }: { w: Wardrobe; tall?: boolean; on: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const g = ref.current, t = g?.querySelector<HTMLElement>('.on')
    if (g && t) g.scrollTop = t.offsetTop - g.offsetTop - t.offsetHeight - 4
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w])
  return <div ref={ref} data-on={on} className={`sk-grid ${tall ? 'tall' : ''}`}>{children}</div>
}
const withCurrent = (list: number[], on: number): number[] => (list.includes(on) ? list : [on, ...list])

const HeadTile = memo(function HeadTile({ w, id, on, onPick }: { w: Wardrobe; id: number; on: boolean; onPick: (id: number) => void }) {
  const src = useMemo(() => viewUrl(headOnly(w, [id, id, 0, 0])), [w, id])
  return <button type="button" tabIndex={-1} className={`sk-tile ${on ? 'on' : ''}`} onClick={() => onPick(id)}><img alt="" src={src} /></button>
}, (a, b) => a.w === b.w && a.id === b.id && a.on === b.on)

const BodyTile = memo(function BodyTile({ w, id, on, onPick }: { w: Wardrobe; id: number; on: boolean; onPick: (id: number) => void }) {
  const src = useMemo(() => { const p = twoParts(w, id); return [viewUrl(p.head, TOP(w.region)), viewUrl(p.body, TOP(w.region))] }, [w, id])
  return <button type="button" tabIndex={-1} className={`sk-tile ${on ? 'on' : ''}`} onClick={() => onPick(id)}><span className="sk-ghost"><img alt="" src={src[0]} /><img alt="" src={src[1]} /></span></button>
}, (a, b) => a.w === b.w && a.id === b.id && a.on === b.on)

// Les vignettes ne sont pas redessinées à chaque clic : elles appellent toujours la dernière action.
function useLatest(f: (id: number) => void): (id: number) => void {
  const last = useRef(f)
  last.current = f
  return useMemo(() => (id: number) => last.current(id), [])
}
export function HeadGrid({ w, on, onPick }: { w: Wardrobe; on: number; onPick: (id: number) => void }) {
  const go = useLatest(onPick)
  return <Grid w={w} on={on}>{withCurrent(w.heads, on).map((id) => <HeadTile key={id} w={w} id={id} on={id === on} onPick={go} />)}</Grid>
}
export function BodyGrid({ w, on, onPick }: { w: Wardrobe; on: number; onPick: (id: number) => void }) {
  const go = useLatest(onPick)
  return <Grid w={w} on={on} tall>{withCurrent(w.bodies, on).map((id) => <BodyTile key={id} w={w} id={id} on={id === on} onPick={go} />)}</Grid>
}

/** Lecture des ROM : bien visible, pour ne pas croire que l'écran est en panne. */
export function SkinLoading({ step }: { step: { game: string; n: number; total: number } | null }) {
  return (
    <div className="sk-load" role="status">
      <strong>{tr('Lecture de tes ROM…', 'Reading your ROMs…')}</strong>
      <div className="sk-bar"><i style={{ transform: `scaleX(${step ? (step.n + 0.6) / step.total : 0.05})` }} /></div>
      <span>{step ? `${step.game} · ${step.n + 1} / ${step.total}` : tr('Ouverture…', 'Opening…')}</span>
      <p>{tr('Les personnages arrivent dans quelques secondes.', 'The characters will be here in a few seconds.')}</p>
    </div>
  )
}

const HAIR_NAMES: [string, string][] = [['D’origine', 'Original'], ['Noir', 'Black'], ['Brun', 'Brown'], ['Châtain', 'Light brown'], ['Blond', 'Blond'], ['Roux', 'Red'], ['Blanc', 'White'], ['Bleu', 'Blue'], ['Vert', 'Green'], ['Rose', 'Pink'], ['Violet', 'Purple']]

/** Une couleur (2 cheveux, 3 peau) choisie sur la tête du personnage, montrée dans chaque teinte. */
export function ColorHeads({ w, skin, field, off = false, onPick }: { w: Wardrobe; skin: Skin; field: 2 | 3; off?: boolean; onPick: (v: number) => void }) {
  const n = field === 2 ? HAIRS.length : SKINS.length, on = skin[field], key = skin.join()
  const label = (k: number): string => (k === 0 ? tr(...HAIR_NAMES[0]) : field === 3 ? tr(`Teinte ${k}`, `Shade ${k}`) : HAIR_NAMES[k] ? tr(...HAIR_NAMES[k]) : tr('Comme le modèle', 'Like the model'))
  const pics = useMemo(() => Array.from({ length: n }, (_, k) => {
    const s = key.split(',').map(Number) as Skin
    s[field] = k
    return viewUrl(headOnly(w, s, field === 2))
  }), [w, key, n, field])
  return (
    <div className={`sk-color f${field} ${off ? 'off' : ''}`}>
      <div className="sk-ch"><b>{field === 2 ? tr('Couleur des cheveux', 'Hair color') : tr('Couleur de peau', 'Skin color')}</b><span>{off ? tr('Pas de cheveux visibles', 'No visible hair') : label(on)}</span></div>
      <div className="sk-heads">
        {pics.map((src, k) => (
          <button key={k} type="button" tabIndex={-1} title={label(k)} disabled={off} className={`sk-tile ${k === on ? 'on' : ''}`} onClick={() => onPick(k)}><img alt="" src={src} /></button>
        ))}
      </div>
    </div>
  )
}

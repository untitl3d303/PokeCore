import { useEffect, useState } from 'react'
import { onRomRegionChange } from './neighbors'
import { STAT_IDS, type StatId } from '@shared/mon'
import { EGG_DEX, STAT_LABELS, type TeamMonView } from '@shared/team'
import ItemIcon from './ItemIcon'
import { tr } from '@shared/lang/tr'

// Éléments communs aux fiches de monstre (équipe, PC du Centre, PC général du lanceur).

// Sprite de face lu dans la ROM (mis en cache ici, une fois par espèce et par chromatique).
const spriteCache = new Map<string, Promise<string | null>>()
onRomRegionChange(() => spriteCache.clear())
function loadSprite(dex: number, shiny: boolean, female: boolean, form = 0): Promise<string | null> {
  const key = `${dex}-${shiny ? 1 : 0}-${female ? 1 : 0}-${form}`
  let p = spriteCache.get(key)
  if (!p) {
    p = window.api
      .getBattleSprites(dex, shiny, { female, form })
      .then((s) => s.front)
      .catch(() => null)
    spriteCache.set(key, p)
    // pas de sprite (ROM pas encore importée) : on réessaiera la prochaine fois
    void p.then((src) => {
      if (!src) spriteCache.delete(key)
    })
  }
  return p
}

export function MonSprite({ dex: realDex, shiny, className, egg, female = false, form: realForm = 0 }: { dex: number; shiny: boolean; className: string; egg?: boolean; female?: boolean; form?: number }) {
  const form = egg ? 0 : realForm
  const dex = egg ? EGG_DEX : realDex // un oeuf montre l'image d'oeuf, jamais son espèce
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setSrc(null)
    void loadSprite(dex, shiny, female, form).then((s) => {
      if (alive) setSrc(s)
    })
    return () => {
      alive = false
    }
  }, [dex, shiny, female, form])
  if (!src) return <span className={className} />
  return <img src={src} alt="" draggable={false} className={`${className} object-contain`} style={{ imageRendering: 'pixelated' }} />
}

export function ivColor(iv: number): string {
  if (iv >= 31) return 'text-emerald-300'
  if (iv >= 25) return 'text-lime-300'
  if (iv >= 15) return 'text-slate-100'
  if (iv >= 5) return 'text-orange-300'
  return 'text-red-400'
}

const RADAR_ORDER: StatId[] = ['hp', 'atk', 'def', 'spe', 'spd', 'spa']

// Hexagone des IV : un sommet par statistique, centre = 0, sommet extérieur = 31.
export function IvHexagon({ ivs, className = 'h-44 w-44' }: { ivs: Record<StatId, number>; className?: string }) {
  const c = 90
  const r = 60
  const point = (i: number, k: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k]
  }
  const poly = (k: (i: number) => number): string => RADAR_ORDER.map((_, i) => point(i, k(i)).join(',')).join(' ')
  return (
    <svg viewBox="0 0 180 180" className={`${className} shrink-0 overflow-visible`}>
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={poly(() => k)} fill="none" stroke="#475569" strokeWidth={k === 1 ? 1.5 : 0.7} />
      ))}
      {RADAR_ORDER.map((_, i) => {
        const [x, y] = point(i, 1)
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#475569" strokeWidth={0.7} />
      })}
      <polygon points={poly((i) => ivs[RADAR_ORDER[i]] / 31)} fill="rgba(251,191,36,0.35)" stroke="#fbbf24" strokeWidth={2} />
      {RADAR_ORDER.map((id, i) => {
        const [x, y] = point(i, 1.3)
        return (
          <text key={id} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="#cbd5e1">
            {STAT_LABELS[id]} {ivs[id]}
          </text>
        )
      })}
    </svg>
  )
}

// Indice d'éclosion d'un oeuf (comme le jeu : plus il est proche, plus le texte est pressant).
export function eggHint(cycles: number): string {
  if (cycles > 10) return tr('Il faudra encore beaucoup de temps avant son éclosion.', 'It will take a long time to hatch.')
  if (cycles > 5) return tr('Qu\'en sortira-t-il ? Ça prendra encore un peu de temps.', 'What will hatch from this? It will take some time.')
  if (cycles > 3) return tr('Il bouge parfois. Il va peut-être bientôt éclore.', 'It moves sometimes. It may be close to hatching.')
  return tr('Il fait du bruit ! Il va bientôt éclore !', 'It is making sounds! It is about to hatch!')
}

export { RibbonList } from './RibbonList'

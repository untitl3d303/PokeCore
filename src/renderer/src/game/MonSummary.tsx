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
function loadSprite(dex: number, shiny: boolean): Promise<string | null> {
  const key = `${dex}-${shiny ? 1 : 0}`
  let p = spriteCache.get(key)
  if (!p) {
    p = window.api
      .getBattleSprites(dex, shiny)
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

export function MonSprite({ dex: realDex, shiny, className, egg }: { dex: number; shiny: boolean; className: string; egg?: boolean }) {
  const dex = egg ? EGG_DEX : realDex // un oeuf montre l'image d'oeuf, jamais son espèce
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setSrc(null)
    void loadSprite(dex, shiny).then((s) => {
      if (alive) setSrc(s)
    })
    return () => {
      alive = false
    }
  }, [dex, shiny])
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
export function IvHexagon({ ivs }: { ivs: Record<StatId, number> }) {
  const c = 90
  const r = 60
  const point = (i: number, k: number): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k]
  }
  const poly = (k: (i: number) => number): string => RADAR_ORDER.map((_, i) => point(i, k(i)).join(',')).join(' ')
  return (
    <svg viewBox="0 0 180 180" className="h-44 w-44 shrink-0 overflow-visible">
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

// Fiche étroite (colonne de droite des PC) : sprite, résumé, stats / IV / EV et hexagone des IV.
export function MonSummary({ mon }: { mon: TeamMonView }) {
  if (mon.egg) {
    return (
      <div className="flex flex-col items-center gap-1 text-xs text-slate-200">
        <MonSprite dex={mon.dex} egg shiny={false} className="h-24 w-24" />
        <div className="text-sm font-semibold">{tr('OEUF', 'EGG')}</div>
        <div className="text-center text-slate-400">{eggHint(mon.eggCycles ?? 0)}</div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1 text-xs text-slate-200">
      <div className="flex justify-center">
        <MonSprite dex={mon.dex} shiny={mon.shiny} className="h-24 w-24" />
      </div>
      <div className={`text-center text-sm font-semibold ${mon.shiny ? 'text-[var(--accent)]' : ''}`}>
        {mon.shiny ? '★ ' : ''}
        {mon.name} {tr('N.', 'Lv.')}{mon.level}
      </div>
      <div className="text-center text-slate-400">
        {mon.species} · {mon.types.join('/')}
      </div>
      <div>
        {tr('Nature', 'Nature')}: {mon.nature} · {tr('Talent', 'Ability')}: {mon.ability}
      </div>
      <div className="flex items-center gap-1">
        {tr('Objet', 'Held item')}: {mon.heldItemNum ? <ItemIcon n={mon.heldItemNum} /> : null} {mon.heldItem ?? '—'}
      </div>
      <div>{tr('Attaques', 'Moves')}: {mon.moves.map((m) => m.name).join(', ') || '—'}</div>
      {mon.link && <div className="text-[var(--accent)]">{mon.link}</div>}
      <table className="w-full">
        <thead>
          <tr className="text-slate-400">
            <th className="text-left font-normal" />
            <th className="font-normal">Stat</th>
            <th className="font-normal">IV</th>
            <th className="font-normal">EV</th>
          </tr>
        </thead>
        <tbody>
          {STAT_IDS.map((id) => (
            <tr key={id} className="border-t border-slate-700/60 text-center">
              <td className="text-left">
                {STAT_LABELS[id]}
                {mon.natureUp === id && <span className="text-red-300"> ▲</span>}
                {mon.natureDown === id && <span className="text-sky-300"> ▼</span>}
              </td>
              <td>{mon.stats[id]}</td>
              <td className={`font-semibold ${ivColor(mon.ivs[id])}`}>{mon.ivs[id]}</td>
              <td>{mon.evs[id]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-center py-1">
        <IvHexagon ivs={mon.ivs} />
      </div>
      <div className="text-slate-400">
        {tr('Puissance Cachée', 'Hidden Power')}: {mon.hiddenPower.type} {mon.hiddenPower.power}
      </div>
    </div>
  )
}

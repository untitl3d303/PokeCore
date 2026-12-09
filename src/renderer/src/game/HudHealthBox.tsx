import type { BattleMon } from '@shared/battle'
import { hpPercent } from '@shared/battleFx'
import { tr } from '@shared/lang/tr'
import { useAnimatedExp } from './HealthBox'
import { STATUS, hpColor } from './hpStyle'

interface Props {
  mon: BattleMon
  side: 'player' | 'foe'
  caught?: boolean
}

// Cadre de PV au style HUD de l'interface (step 391) : plaque sombre à coin coupé, équerres de la couleur du HUD,
// nom en capitales espacées, barre de PV graduée. Couleurs = variables CSS du HUD (rouge, bleu ou vert, assets/hud.css).
// Tailles en cqw = % de la largeur du cadre (réglage « Taille des cadres »).
const line = (a: number): string => `rgb(var(--hud-rgb) / ${a})`
const soft = (a: number): string => `rgb(var(--hud-soft-rgb) / ${a})`
const corner = (pos: string): string => `linear-gradient(${line(1)}, ${line(1)}) ${pos} / 5cqw 0.5cqw no-repeat, linear-gradient(${line(1)}, ${line(1)}) ${pos} / 0.5cqw 5cqw no-repeat`

export default function HudHealthBox({ mon, side, caught }: Props) {
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const ratio = mon.maxHp > 0 ? Math.max(0, Math.min(1, (mon.hpBar ?? mon.hp) / mon.maxHp)) : 0
  const pct = hpPercent(mon.hpBar ?? mon.hp, mon.maxHp)
  const st = mon.status ? STATUS[mon.status] : undefined
  const hp = hpColor(ratio)
  const foe = side === 'foe'
  const glow = '0 0 1.2cqw rgb(var(--hud-rgb) / 0.55)'
  // coin coupé : en haut à droite pour l'adversaire, en bas à droite pour le joueur
  const cut = foe
    ? 'polygon(0 0, calc(100% - 6cqw) 0, 100% 6cqw, 100% 100%, 0 100%)'
    : 'polygon(0 0, 100% 0, 100% calc(100% - 6cqw), calc(100% - 6cqw) 100%, 0 100%)'
  const chip = (bg: string, children: React.ReactNode): React.JSX.Element => (
    <span
      style={{
        background: bg,
        color: '#fff',
        fontSize: '4.2cqw',
        fontWeight: 700,
        letterSpacing: '0.08em',
        padding: '0.3cqw 1.6cqw',
        clipPath: 'polygon(1.2cqw 0, 100% 0, calc(100% - 1.2cqw) 100%, 0 100%)'
      }}
    >
      {children}
    </span>
  )
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div
        style={{
          position: 'relative',
          clipPath: cut,
          padding: '2.4cqw 4cqw 2.6cqw 5cqw',
          color: '#f4f6fb',
          lineHeight: 1.05,
          fontFamily: "'Bahnschrift', 'Segoe UI', system-ui, sans-serif",
          background: [
            corner(foe ? 'bottom left' : 'top left'),
            `linear-gradient(90deg, ${line(1)}, ${line(1)}) left / 1.2cqw 100% no-repeat`,
            `linear-gradient(${soft(0.06)} 1px, transparent 1px) 0 0 / 4cqw 4cqw`,
            `linear-gradient(90deg, rgb(var(--hud-panel-rgb) / 0.95), rgb(var(--hud-panel-rgb) / 0.78) 70%, rgb(var(--hud-panel-rgb) / 0.6))`
          ].join(', '),
          boxShadow: `inset 0 0 0 1px ${line(0.35)}`
        }}
      >
        {/* ligne 1 : nom, sexe, Shiny, déjà capturé · niveau à droite */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '1.6cqw', minWidth: 0 }}>
          <span
            style={{
              fontSize: '7cqw',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              textShadow: glow,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0
            }}
          >
            {mon.name}
          </span>
          {mon.gender && (
            <span style={{ fontSize: '6cqw', fontWeight: 700, color: mon.gender === 'M' ? '#5aa8ff' : '#ff7a9a' }}>{mon.gender === 'M' ? '♂' : '♀'}</span>
          )}
          {mon.shiny && <span style={{ fontSize: '5.6cqw', color: '#ffd24a', textShadow: '0 0 1cqw #ffd24a' }}>★</span>}
          {caught && (
            <span
              title={tr('Déjà capturé', 'Already caught')}
              style={{ flex: 'none', alignSelf: 'center', width: '3.2cqw', height: '3.2cqw', borderRadius: '50%', background: '#e8302a', border: '0.5cqw solid rgba(255,255,255,0.9)' }}
            />
          )}
          <span style={{ flex: 1 }} />
          <span style={{ flex: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: '4cqw', color: soft(0.8), letterSpacing: '0.1em' }}>{tr('N.', 'LV.')}</span>
            <span style={{ fontSize: '6.6cqw', fontVariantNumeric: 'tabular-nums', textShadow: glow }}>{mon.level}</span>
          </span>
        </div>
        {/* ligne 2 : statut, « PV », barre graduée */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.6cqw', marginTop: '1.6cqw' }}>
          {st && chip(st.color, st.label)}
          <span style={{ fontSize: '4cqw', fontWeight: 700, letterSpacing: '0.12em', color: soft(0.85) }}>{tr('PV', 'HP')}</span>
          <div
            style={{
              position: 'relative',
              flex: 1,
              height: '3.4cqw',
              background: 'rgba(0,0,0,0.55)',
              boxShadow: `inset 0 0 0 1px ${line(0.4)}`,
              clipPath: 'polygon(1.4cqw 0, 100% 0, calc(100% - 1.4cqw) 100%, 0 100%)'
            }}
          >
            <div
              style={{
                width: `${ratio * 100}%`,
                height: '100%',
                background: `linear-gradient(180deg, ${hp}, ${hp}cc)`,
                boxShadow: `0 0 1.5cqw ${hp}`,
                transition: 'background-color 0.2s'
              }}
            />
            {/* graduations tous les 10 % */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), rgba(0,0,0,0.5) calc(10% - 1px) 10%)'
              }}
            />
          </div>
        </div>
        {/* ligne 3 : PV en chiffres (joueur) ou pourcentage (adversaire) */}
        <div
          style={{
            marginTop: '1cqw',
            textAlign: 'right',
            fontSize: '5.2cqw',
            fontWeight: 700,
            letterSpacing: '0.04em',
            fontVariantNumeric: 'tabular-nums',
            textShadow: glow
          }}
        >
          {foe ? `${pct}%` : (
            <>
              {mon.hp}
              <span style={{ color: soft(0.7) }}> / {mon.maxHp}</span>
            </>
          )}
        </div>
        {!foe && (
          <div style={{ marginTop: '1cqw', height: '1.2cqw', background: 'rgba(0,0,0,0.55)', boxShadow: `inset 0 0 0 1px ${line(0.25)}` }}>
            <div style={{ width: `${Math.max(0, Math.min(1, exp)) * 100}%`, height: '100%', background: '#4fb4ff', boxShadow: '0 0 1cqw #4fb4ff' }} />
          </div>
        )}
      </div>
    </div>
  )
}

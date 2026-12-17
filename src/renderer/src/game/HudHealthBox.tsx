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

// Cadre de PV au style HUD de l'interface (step 391 ; step 490 : version « 3½ » choisie par le joueur, façon Blanc 2).
// Deux bandeaux penchés du même angle autour du haut du cadre, donc sur la même diagonale : le nom (avec « // » néon)
// puis « PV » + barre. Fond sombre teinté de la couleur du HUD, lignes d'écran + reflet en haut, trait épais le long
// de la diagonale, trait en bas. Chiffres sans fond. Texte en Segoe UI demi-gras penché (Black puis gras jugés trop massifs), ombre noire, « N. » jaune (choix du joueur).
// Couleurs = variables CSS du HUD (rouge, bleu ou vert, assets/hud.css).
// Tailles en cqw = % de la largeur du cadre (réglage « Taille des cadres »).
const line = (a: number): string => `rgb(var(--hud-rgb) / ${a})`
const soft = (a: number): string => `rgb(var(--hud-soft-rgb) / ${a})`
const panel = (a: number): string => `rgb(var(--hud-panel-rgb) / ${a})`
const glow = '0 0.25cqw 0 #000, 0 0 1.2cqw rgba(0, 0, 0, 0.9)' // ombre noire sous le texte
const SKEW = 'skewX(-20deg)'
const UNSKEW = 'skewX(20deg)'
const X0 = 7 // bord gauche des bandeaux en haut du cadre (cqw)
const NAME_H = 10
const GAP = 1.4
const BAR_H = 5.6

const texture = [
  `linear-gradient(90deg, ${line(1)} 0 1cqw, transparent 1cqw)`,
  `linear-gradient(90deg, ${line(0.95)}, ${line(0.15)} 75%) bottom / 100% 0.45cqw no-repeat`,
  'linear-gradient(180deg, rgba(255,255,255,0.14), transparent 45%)',
  'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 3px)',
  `linear-gradient(90deg, ${line(0.06)}, ${line(0.18)})`,
  `linear-gradient(90deg, ${panel(0.9)}, ${panel(0.72)} 70%, ${panel(0.6)})`
].join(', ')

// bandeau penché autour du haut du cadre : tous les bandeaux ont leurs bords sur les mêmes diagonales
function Band({ top, height }: { top: number; height: number }): React.JSX.Element {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${X0}cqw`,
        width: `calc(100% - ${X0 + 2}cqw)`,
        top: `${top}cqw`,
        height: `${height}cqw`,
        transform: SKEW,
        transformOrigin: `0 ${-top}cqw`,
        background: texture,
        boxShadow: `inset 0 0 0 1px ${line(0.45)}`
      }}
    />
  )
}

export default function HudHealthBox({ mon, side, caught }: Props) {
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const ratio = mon.maxHp > 0 ? Math.max(0, Math.min(1, (mon.hpBar ?? mon.hp) / mon.maxHp)) : 0
  const pct = hpPercent(mon.hpBar ?? mon.hp, mon.maxHp)
  const st = mon.status ? STATUS[mon.status] : undefined
  const hp = hpColor(ratio)
  const foe = side === 'foe'
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div
        style={{
          position: 'relative',
          color: '#f4f6fb',
          lineHeight: 1,
          fontWeight: 600,
          fontStyle: 'italic',
          fontFamily: "'Segoe UI Semibold', 'Segoe UI', system-ui, sans-serif"
        }}
      >
        <Band top={0} height={NAME_H} />
        <Band top={NAME_H + GAP} height={BAR_H} />
        {/* bandeau du nom : « // », nom, sexe, Shiny, déjà capturé · niveau à droite */}
        <div style={{ position: 'relative', height: `${NAME_H}cqw`, display: 'flex', alignItems: 'center', gap: '1.6cqw', minWidth: 0, padding: '0 6cqw 0 6.5cqw' }}>
          <span
            style={{
              flex: 'none',
              alignSelf: 'stretch',
              margin: '1.6cqw 0',
              width: '3cqw',
              background: `linear-gradient(90deg, ${line(1)} 0 35%, transparent 35% 60%, ${line(0.6)} 60%)`,
              transform: SKEW,
              boxShadow: `0 0 1cqw ${line(0.6)}`
            }}
          />
          <span
            style={{
              fontSize: '7cqw',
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
          {mon.gender && <span style={{ fontSize: '6cqw', color: mon.gender === 'M' ? '#5aa8ff' : '#ff7a9a' }}>{mon.gender === 'M' ? '♂' : '♀'}</span>}
          {mon.shiny && <span style={{ fontSize: '5.6cqw', color: '#ffd24a', textShadow: '0 0 1cqw #ffd24a' }}>★</span>}
          {caught && (
            <span
              title={tr('Déjà capturé', 'Already caught')}
              style={{ flex: 'none', width: '3.2cqw', height: '3.2cqw', borderRadius: '50%', background: '#e8302a', border: '0.5cqw solid rgba(255,255,255,0.9)' }}
            />
          )}
          <span style={{ flex: 1 }} />
          <span style={{ flex: 'none', whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: '4cqw', color: '#ffd24a', letterSpacing: '0.1em' }}>{tr('N.', 'LV.')}</span>
            <span style={{ fontSize: '6.6cqw', fontVariantNumeric: 'tabular-nums', textShadow: glow }}>{mon.level}</span>
          </span>
        </div>
        {/* bandeau de la barre : statut, « PV », barre graduée */}
        <div style={{ position: 'relative', marginTop: `${GAP}cqw`, height: `${BAR_H}cqw`, display: 'flex', alignItems: 'center', gap: '1.6cqw', padding: '0 10cqw 0 4cqw' }}>
          {st && (
            <span style={{ background: st.color, color: '#fff', fontSize: '3.6cqw', letterSpacing: '0.08em', padding: '0.3cqw 1.6cqw', transform: SKEW }}>
              <span style={{ display: 'inline-block', transform: UNSKEW }}>{st.label}</span>
            </span>
          )}
          <span style={{ fontSize: '4cqw', fontStyle: 'italic', letterSpacing: '0.1em', color: soft(1), textShadow: glow }}>{tr('PV', 'HP')}</span>
          <div style={{ position: 'relative', flex: 1, height: '2.8cqw', background: 'rgba(0,0,0,0.6)', boxShadow: `inset 0 0 0 1px ${line(0.6)}`, transform: SKEW }}>
            <div
              style={{
                width: `${ratio * 100}%`,
                height: '100%',
                background: `linear-gradient(180deg, rgba(255,255,255,0.4) 0 30%, rgba(255,255,255,0) 30%), ${hp}`,
                boxShadow: `0 0 1.5cqw ${hp}`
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
        {/* PV en chiffres (joueur) ou pourcentage (adversaire), sans fond */}
        <div
          style={{
            position: 'relative',
            marginTop: '1cqw',
            paddingRight: '12cqw',
            textAlign: 'right',
            fontSize: '5.2cqw',
            letterSpacing: '0.06em',
            fontVariantNumeric: 'tabular-nums',
            textShadow: glow
          }}
        >
          {foe ? `${pct}%` : (
            <>
              {mon.hp}
              <span style={{ color: soft(0.75) }}> / {mon.maxHp}</span>
            </>
          )}
        </div>
        {!foe && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.4cqw', marginTop: '0.6cqw', padding: '0 14cqw 0 1cqw' }}>
            <span style={{ fontSize: '3.4cqw', letterSpacing: '0.06em', color: '#7cc8ff', textShadow: glow }}>EXP</span>
            <div style={{ flex: 1, height: '1.2cqw', background: 'rgba(0,0,0,0.55)', transform: SKEW }}>
              <div style={{ width: `${Math.max(0, Math.min(1, exp)) * 100}%`, height: '100%', background: '#4fb4ff', boxShadow: '0 0 1cqw #4fb4ff' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

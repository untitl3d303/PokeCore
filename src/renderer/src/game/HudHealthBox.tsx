import { useRef } from 'react'
import type { BattleMon } from '@shared/battle'
import { hpPercent } from '@shared/battleFx'
import { tr } from '@shared/lang/tr'
import { PIXEL_ICONS, displayName, pixelScale } from '@shared/pixelFont'
import { useAnimatedExp } from './HealthBox'
import { STATUS, hpColor } from './hpStyle'
import { PixelIconView, PixelText, useHudFont, useWidth } from './PixelText'

interface Props {
  mon: BattleMon
  side: 'player' | 'foe'
  caught?: boolean
}

// Cadre de PV au style HUD de l'interface (step 391 ; step 490 : version « 3½ » choisie par le joueur, façon Blanc 2).
// Deux bandeaux penchés du même angle autour du haut du cadre, donc sur la même diagonale : le nom (avec « // » néon)
// puis « PV » + barre. Fond sombre teinté de la couleur du HUD, lignes d'écran + reflet en haut, trait épais le long
// de la diagonale, trait en bas. Chiffres sans fond.
// Step 495 (choix du joueur) : texte en pixels avec la police « System » de Windows (lue sur le PC, PixelText),
// lettres gris clair à léger bord lumineux couleur du HUD, noms en minuscules, sexe et Shiny dessinés en pixels.
// Sans cette police : Bahnschrift, mêmes couleurs.
// Couleurs = variables CSS du HUD (rouge, bleu ou vert, assets/hud.css).
// Tailles en cqw = % de la largeur du cadre (réglage « Taille des cadres »).
const line = (a: number): string => `rgb(var(--hud-rgb) / ${a})`
const panel = (a: number): string => `rgb(var(--hud-panel-rgb) / ${a})`
const INK = '#cfd1d6'
const EDGE = 'drop-shadow(0 0 0.15cqw rgb(var(--hud-rgb) / 0.55)) drop-shadow(0 0 1cqw rgb(var(--hud-rgb) / 0.4))'
const EDGE_TEXT = '0 0 0.15cqw rgb(var(--hud-rgb) / 0.55), 0 0 1cqw rgb(var(--hud-rgb) / 0.4)'
// contour sombre des chiffres posés sans fond : lisibles aussi sur un décor clair (un seul tour, deux font un pavé noir)
const DARK = ['0.25cqw 0', '-0.25cqw 0', '0 0.25cqw', '0 -0.25cqw']
const OUTLINE = DARK.map((at) => `drop-shadow(${at} 0 rgb(0 0 0 / 0.9))`).join(' ')
const OUTLINE_TEXT = DARK.concat(DARK).map((at) => `${at} 0.15cqw #000`).join(', ')
const SKEW = 'skewX(-20deg)'
const UNSKEW = 'skewX(20deg)'
const X0 = 7 // bord gauche des bandeaux en haut du cadre (cqw)
const NAME_H = 10
const GAP = 1.4
const BAR_H = 5.6
const NAME_SIZE = 5.6 // hauteur des lettres du nom (cqw)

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
  const box = useRef<HTMLDivElement>(null)
  const width = useWidth(box)
  const font = useHudFont()
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const ratio = mon.maxHp > 0 ? Math.max(0, Math.min(1, (mon.hpBar ?? mon.hp) / mon.maxHp)) : 0
  const pct = hpPercent(mon.hpBar ?? mon.hp, mon.maxHp)
  const st = mon.status ? STATUS[mon.status] : undefined
  const hp = hpColor(ratio)
  const foe = side === 'foe'
  const px = (cqw: number): number => (cqw * width) / 100
  // agrandissement des pixels du nom, repris par les symboles (sexe, Shiny)
  const k = font ? pixelScale(font, px(NAME_SIZE)) : Math.max(1, Math.round(px(NAME_SIZE) / 12))
  // texte : en pixels si la police est là, sinon Bahnschrift (couleur « --variable » = couleur du thème)
  const text = (s: string, cqw: number, color = INK, outline = false): React.JSX.Element =>
    font ? (
      <PixelText font={font} text={s} px={px(cqw)} color={color} style={{ filter: outline ? OUTLINE : EDGE }} />
    ) : (
      <span
        style={{
          fontSize: `${cqw / 0.7}cqw`,
          color: color.startsWith('--') ? `rgb(var(${color}))` : color,
          textShadow: outline ? OUTLINE_TEXT : EDGE_TEXT,
          whiteSpace: 'nowrap'
        }}
      >
        {s}
      </span>
    )
  const icon = (name: keyof typeof PIXEL_ICONS, glow: string, title?: string): React.JSX.Element => (
    <span title={title} style={{ flex: 'none', display: 'flex' }}>
      <PixelIconView icon={PIXEL_ICONS[name]} k={k} style={{ filter: `drop-shadow(0 0 0.7cqw ${glow})` }} />
    </span>
  )
  return (
    <div ref={box} style={{ containerType: 'inline-size', width: '100%' }}>
      <div
        style={{
          position: 'relative',
          color: INK,
          lineHeight: 1,
          fontWeight: 700,
          fontFamily: "'Bahnschrift', 'DIN Alternate', 'Segoe UI', system-ui, sans-serif"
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
          <div style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', padding: '1cqw 0' }}>{text(displayName(mon.name), NAME_SIZE)}</div>
          {mon.gender && icon(mon.gender === 'M' ? 'male' : 'female', mon.gender === 'M' ? 'rgb(90 168 255 / 0.5)' : 'rgb(255 122 154 / 0.5)')}
          {mon.shiny && icon('shiny', 'rgb(255 210 74 / 0.55)')}
          {caught && (
            <span
              title={tr('Déjà capturé', 'Already caught')}
              style={{ flex: 'none', width: '3.2cqw', height: '3.2cqw', borderRadius: '50%', background: '#e8302a', border: '0.5cqw solid rgba(255,255,255,0.9)' }}
            />
          )}
          <span style={{ flex: 1 }} />
          <span style={{ flex: 'none', display: 'flex', alignItems: 'flex-end', gap: '0.8cqw' }}>
            {text(tr('N.', 'LV.'), 3.4, '#ffd24a')}
            {text(String(mon.level), 5)}
          </span>
        </div>
        {/* bandeau de la barre : statut, « PV », barre graduée */}
        <div style={{ position: 'relative', marginTop: `${GAP}cqw`, height: `${BAR_H}cqw`, display: 'flex', alignItems: 'center', gap: '1.6cqw', padding: '0 10cqw 0 4cqw' }}>
          {st && (
            <span style={{ background: st.color, padding: '0.5cqw 1.6cqw', transform: SKEW }}>
              <span style={{ display: 'flex', transform: UNSKEW }}>{text(st.label, 3, '#ffffff')}</span>
            </span>
          )}
          {text(tr('PV', 'HP'), 3.2, '--hud-soft-rgb')}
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
        <div style={{ position: 'relative', marginTop: '1.4cqw', paddingRight: '12cqw', display: 'flex', justifyContent: 'flex-end' }}>
          {text(foe ? `${pct}%` : `${mon.hp}/${mon.maxHp}`, 4.2, INK, true)}
        </div>
        {!foe && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.4cqw', marginTop: '0.8cqw', padding: '0 14cqw 0 1cqw' }}>
            {text('EXP', 2.8, '#7cc8ff')}
            <div style={{ flex: 1, height: '1.2cqw', background: 'rgba(0,0,0,0.55)', transform: SKEW }}>
              <div style={{ width: `${Math.max(0, Math.min(1, exp)) * 100}%`, height: '100%', background: '#4fb4ff', boxShadow: '0 0 1cqw #4fb4ff' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

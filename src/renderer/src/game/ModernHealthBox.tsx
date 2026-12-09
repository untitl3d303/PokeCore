import { useSyncExternalStore } from 'react'
import type { BattleMon } from '@shared/battle'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { useAnimatedExp } from './HealthBox'
import { hpPercent } from '@shared/battleFx'
import { tr } from '@shared/lang/tr'
import { STATUS, hpColor } from './hpStyle'
import HudHealthBox from './HudHealthBox'

interface Props {
  mon: BattleMon
  side: 'player' | 'foe'
  caught?: boolean // adversaire sauvage dont l'espèce est déjà capturée
}

// Ajoute une transparence à une couleur #rrggbb (a de 0 à 1).
function alpha(hex: string, a: number): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex + Math.round(a * 255).toString(16).padStart(2, '0') : hex
}

// Cadre de PV moderne : style HUD (par défaut) ou Z-A.
// Z-A : sans plaque (le décor se voit autour), aux emplacements des cadres du jeu.
// Ligne 1 : niveau, sexe, statut ; ligne 2 : nom ; ligne 3 : barre de PV (chiffres à droite pour le joueur) ; fine barre d'expérience.
// Tailles en cqw = % de la largeur du cadre ; couleurs réglables (Paramètres > Thème).
export default function ModernHealthBox(p: Props) {
  const za = useSyncExternalStore(subscribeDisplay, () => getDisplay().boxStyle === 'za')
  return za ? <ZaHealthBox {...p} /> : <HudHealthBox {...p} />
}

// Ancien cadre moderne, gardé comme option « Z-A » (Paramètres > Style et couleurs).
function ZaHealthBox({ mon, side, caught }: Props) {
  const d = useSyncExternalStore(subscribeDisplay, getDisplay)
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const ratio = mon.maxHp > 0 ? Math.max(0, Math.min(1, (mon.hpBar ?? mon.hp) / mon.maxHp)) : 0
  const pct = hpPercent(mon.hpBar ?? mon.hp, mon.maxHp)
  const st = mon.status ? STATUS[mon.status] : undefined
  // pas de plaque : le texte se détache du décor par un contour sombre fin et net
  const text = '0 0 0.6cqw rgba(0,0,0,0.75), 0 0.35cqw 0 rgba(0,0,0,0.55)'
  const chip: React.CSSProperties = {
    background: alpha(d.hudBorder, 0.85),
    color: '#fff',
    padding: '0.4cqw 1.8cqw',
    fontSize: '5cqw',
    fontWeight: 700,
    borderRadius: '1.2cqw'
  }
  return (
    <div style={{ containerType: 'inline-size', width: '100%' }}>
      <div
        style={{
          lineHeight: 1.05,
          display: 'flex',
          flexDirection: 'column',
          gap: '1.4cqw',
          color: d.hudText
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.6cqw' }}>
          <span style={chip}>N.{mon.level}</span>
          {mon.gender && (
            <span style={{ fontSize: '6.5cqw', fontWeight: 700, color: mon.gender === 'M' ? '#5aa8ff' : '#ff7a9a', textShadow: text }}>
              {mon.gender === 'M' ? '♂' : '♀'}
            </span>
          )}
          {st && <span style={{ ...chip, background: st.color }}>{st.label}</span>}
          {mon.shiny && <span style={{ fontSize: '6cqw', color: '#ffd24a', textShadow: text }}>★</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2cqw', minWidth: 0 }}>
          <div
            style={{
              fontSize: '8cqw',
              fontWeight: 700,
              textShadow: text,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {mon.name}
          </div>
          {caught && (
            // espèce déjà capturée (dex du joueur) : point rouge, comme la petite Ball du jeu
            <span
              title={tr('Déjà capturé', 'Already caught')}
              style={{
                flex: 'none',
                width: '3.6cqw',
                height: '3.6cqw',
                borderRadius: '50%',
                background: '#e8302a',
                border: '0.5cqw solid rgba(255,255,255,0.9)',
                boxShadow: '0 0 0.6cqw rgba(0,0,0,0.75)'
              }}
            />
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '2cqw' }}>
          <div
            style={{
              flex: 1,
              height: '3.6cqw',
              background: alpha(d.hudBg, 0.7),
              border: `0.4cqw solid ${alpha(d.hudBorder, 0.8)}`,
              borderRadius: '2cqw',
              overflow: 'hidden'
            }}
          >
            <div style={{ width: `${ratio * 100}%`, height: '100%', background: hpColor(ratio), borderRadius: '2cqw' }} />
          </div>
          <span style={{ fontSize: '5.6cqw', fontWeight: 700, textShadow: text, fontVariantNumeric: 'tabular-nums' }}>
            {side === 'player' ? `${mon.hp}/${mon.maxHp}` : `${pct}%`}
          </span>
        </div>
        {side === 'player' && (
          <div style={{ height: '1.6cqw', background: alpha(d.hudBg, 0.7), borderRadius: '1cqw', overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(0, Math.min(1, exp)) * 100}%`, height: '100%', background: '#3898e0' }} />
          </div>
        )}
      </div>
    </div>
  )
}

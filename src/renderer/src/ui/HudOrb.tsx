import { useId } from 'react'

// Logo animé du lanceur en style HUD (step 573, maquette validée) : ball (moitié haute lumineuse rayée, bandeau,
// bouton au cœur qui pulse) et 3 anneaux qui tournent lentement. Couleurs du thème (assets/hud.css .hud-orb).
// Visible seulement en style HUD ; le cadre (ui/HudFrame) arrête la ligne de l'en-tête à sa droite.
export default function HudOrb() {
  const id = useId().replace(/:/g, '')
  const stop = (offset: number, alpha: number) => <stop offset={offset} style={{ stopColor: 'rgb(var(--hud-rgb))', stopOpacity: alpha }} />
  return (
    <svg className="hud-orb" viewBox="-30 -30 60 60" aria-hidden>
      <defs>
        <clipPath id={`${id}c`}>
          <circle r="20.2" />
        </clipPath>
        <radialGradient id={`${id}g`} cx="30%" cy="30%" r="80%">
          {stop(0, 0.6)}
          {stop(0.6, 0.2)}
          {stop(1, 0.08)}
        </radialGradient>
      </defs>
      <circle r="21" className="o-bg" />
      <g clipPath={`url(#${id}c)`}>
        <rect x="-21" y="-21" width="42" height="21" fill={`url(#${id}g)`} />
        <path d="M-21 -18 H21 M-21 -15 H21 M-21 -12 H21 M-21 -9 H21 M-21 -6 H21" className="o-scan" />
        <rect x="-21" y="-2.8" width="42" height="5.6" className="o-band" />
      </g>
      <circle r="21" className="o-ln" strokeWidth="1.5" />
      <circle r="8.3" className="o-btn" strokeWidth="1.5" />
      <circle r="3.6" className="o-core" />
      <circle className="o-ring o-r1" r="23.6" strokeWidth="1.8" strokeDasharray="20 3 6 3 3 3 26 6 9 3 2 14 22 4 8" />
      <circle className="o-ring o-r2" r="26.4" strokeWidth="2.4" strokeOpacity="0.85" strokeDasharray="1.2 2 1.2 2 1.2 2 1.2 30 1.2 2 1.2 2 1.2 45 1.2 2 1.2 2 1.2 60" />
      <circle className="o-ring o-r3" r="29" strokeWidth="1.2" strokeDasharray="40 20 26 30 14 52" />
    </svg>
  )
}

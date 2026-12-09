// Décor du style « HUD » (voir assets/hud.css) : quadrillage, balayage et cadre de lignes en SVG.
// Purement décoratif (aucun clic) ; le SVG s'étire à la fenêtre, les traits gardent leur épaisseur.
// Couleurs = variables CSS du thème HUD (rouge, bleu ou vert).

const TICKS = Array.from({ length: 41 }, (_, i) => 380 + i * 6)
const c = (alpha: number, soft = false): string => `rgb(var(${soft ? '--hud-soft-rgb' : '--hud-rgb'}) / ${alpha})`

export default function HudFrame() {
  return (
    <>
      <div className="hud-grid" />
      <div className="hud-scan" />
      <svg className="hud-frame" viewBox="0 0 1000 700" preserveAspectRatio="none" aria-hidden>
        <g fill="none" strokeLinejoin="miter">
          {/* cadre extérieur à coins coupés */}
          <path d="M40 10 H960 L990 40 V660 L960 690 H40 L10 660 V40 Z" style={{ stroke: c(0.28) }} strokeWidth="1" />
          {/* équerres épaisses aux 4 coins */}
          <path d="M10 120 V40 L40 10 H170" style={{ stroke: c(1, true) }} strokeWidth="3" />
          <path d="M990 120 V40 L960 10 H830" style={{ stroke: c(1, true) }} strokeWidth="3" />
          <path d="M10 580 V660 L40 690 H170" style={{ stroke: c(1, true) }} strokeWidth="3" />
          <path d="M990 580 V660 L960 690 H830" style={{ stroke: c(1, true) }} strokeWidth="3" />
          {/* trapèzes en haut et en bas au centre */}
          <path d="M290 2 L320 20 H680 L710 2" style={{ stroke: c(1) }} strokeWidth="2" />
          <path d="M340 26 H660" style={{ stroke: c(0.4) }} strokeWidth="1" />
          <path d="M290 698 L320 680 H680 L710 698" style={{ stroke: c(1) }} strokeWidth="2" />
          {/* traits obliques sur les côtés */}
          <path d="M22 200 L36 220 V480 L22 500" style={{ stroke: c(0.45, true) }} strokeWidth="1" />
          <path d="M978 200 L964 220 V480 L978 500" style={{ stroke: c(0.45, true) }} strokeWidth="1" />
        </g>
        {/* graduations en bas */}
        <g style={{ stroke: c(0.5, true) }} strokeWidth="1">
          {TICKS.map((x, i) => (
            <line key={x} x1={x} x2={x} y1={i % 5 === 0 ? 664 : 668} y2={673} />
          ))}
        </g>
        {/* petits carrés d'état près des coins */}
        <g fill="none" style={{ stroke: c(0.55, true) }} strokeWidth="1">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={`a${i}`} x={60 + i * 11} y={674} width={7} height={6} />
          ))}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={`b${i}`} x={874 + i * 11} y={674} width={7} height={6} />
          ))}
        </g>
      </svg>
    </>
  )
}

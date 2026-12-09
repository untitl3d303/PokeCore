// Écran de chargement du premier démarrage (aux couleurs de l'écran titre Rouge Feu : bandeau orange, fond noir, bandeau rouge sombre).
// L'illustration de la ROM s'ajoutera ici quand elle sera extraite ; en attendant, seulement des formes.
import { tr } from '@shared/lang/tr'

export default function LoadingScreen({ pct }: { pct: number }) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-black">
      <div className="h-[6%] bg-[#f86800]" />
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <div className="font-mono text-xl uppercase tracking-[0.3em] text-white">{tr('Chargement', 'Loading')}</div>
        <div className="h-3 w-64 overflow-hidden rounded-sm border border-white/60 bg-black">
          <div className="h-full bg-[#f86800] transition-[width] duration-150" style={{ width: `${Math.round(pct * 100)}%` }} />
        </div>
      </div>
      <div className="h-[6%] bg-[#780000]" />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import { tr } from '@shared/lang/tr'

// Écran « Mon personnage » sans ROM GBA : le héros et l'héroïne de Platine (tenue de base), portraits de la ROM DS.
const HEROES = [613, 616] // fiches de dresseur qui portent la classe du héros et de l'héroïne

/** null : lecture en cours ; tableau vide : pas de ROM Platine. */
export function useSinnohHeroes(wanted: boolean): string[] | null {
  const [pics, setPics] = useState<string[] | null>(null)
  useEffect(() => {
    if (!wanted) return
    let alive = true
    void Promise.all(HEROES.map((id) => window.api.getTrainerPic(SINNOH_TRAINER + id).catch(() => null))).then(
      (r) => alive && setPics(r.every(Boolean) ? (r as string[]) : [])
    )
    return () => {
      alive = false
    }
  }, [wanted])
  return wanted ? pics : []
}

export default function SinnohHeroes({ pics }: { pics: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-4">
        {pics.map((p, i) => (
          <figure key={i} className="flex flex-col items-center gap-1">
            <img src={`data:image/png;base64,${p}`} alt="" draggable={false} className="h-40 w-40 rounded-xl bg-slate-800 object-contain p-2" style={{ imageRendering: 'pixelated' }} />
            <figcaption className="text-xs text-slate-300">{i ? tr('Héroïne', 'Heroine') : tr('Héros', 'Hero')}</figcaption>
          </figure>
        ))}
      </div>
      <p className="text-sm text-slate-300">
        {tr('À Sinnoh, tu joues le héros ou l’héroïne de Platine en tenue de base (choix au début de la partie).', 'In Sinnoh you play the Platinum hero or heroine in their base outfit (chosen when the game starts).')}
      </p>
      <div aria-disabled className="flex flex-col gap-1 opacity-40">
        {[tr('Corps', 'Body'), tr('Coiffure', 'Hair'), tr('Chapeau', 'Hat')].map((n) => (
          <div key={n} className="flex items-center gap-2 text-sm text-slate-400">
            <span className="w-16">{n}</span>
            <span className="h-8 flex-1 rounded-lg bg-slate-800" />
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400">
        {tr('Grisé : ces pièces sont faites avec les personnages d’une ROM GBA (Rouge Feu, Vert Feuille ou Émeraude).', 'Greyed out: these parts are built from the characters of a GBA ROM (FireRed, LeafGreen or Emerald).')}
      </p>
    </div>
  )
}

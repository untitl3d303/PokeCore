import { useEffect, useState } from 'react'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import type { TrainerCard } from '@shared/api'

const hours = (s: number): string => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
const num = (n: number): string => n.toLocaleString('fr-FR')

// Onglet Dresseur : carte du joueur (temps de jeu, argent, badges, captures, pas) puis la boîte à badges de Kanto : un badge par emplacement, forme vide (silhouette) tant qu'on ne l'a pas.
// Le drapeau base + n (0x820 Kanto, 0x867 Hoenn) dit si le badge n est gagné ; les sprites viennent de la ROM (cache).
export const BADGES: { readonly name: string; readonly leader: string }[] = [
  { get name() { return tr('Badge Roche', 'Boulder Badge') }, get leader() { return tr('Pierre', 'Brock') } },
  { get name() { return tr('Badge Cascade', 'Cascade Badge') }, get leader() { return tr('Ondine', 'Misty') } },
  { get name() { return tr('Badge Foudre', 'Thunder Badge') }, get leader() { return tr('Major Bob', 'Lt. Surge') } },
  { get name() { return tr('Badge Arc-en-ciel', 'Rainbow Badge') }, get leader() { return tr('Erika', 'Erika') } },
  { get name() { return tr('Badge Âme', 'Soul Badge') }, get leader() { return tr('Koga', 'Koga') } },
  { get name() { return tr('Badge Marais', 'Marsh Badge') }, get leader() { return tr('Morgane', 'Sabrina') } },
  { get name() { return tr('Badge Volcan', 'Volcano Badge') }, get leader() { return tr('Auguste', 'Blaine') } },
  { get name() { return tr('Badge Terre', 'Earth Badge') }, get leader() { return tr('Giovanni', 'Giovanni') } }
]

interface Props {
  flags: number[]
  base?: number // drapeau du badge 0 (0x820 Kanto, 0x867 Hoenn)
  onClose: () => void
}

export default function BadgeScreen({ flags, base = 0x820, onClose }: Props) {
  const [imgs, setImgs] = useState<(string | null)[]>([])
  const [card, setCard] = useState<TrainerCard | null>(null)
  useEffect(() => {
    void window.api.getTrainerCard().then(setCard).catch(() => setCard(null))
  }, [])
  useEffect(() => {
    let alive = true
    void Promise.all(BADGES.map((_, i) => window.api.getBadgeImage(i).catch(() => null))).then((r) => alive && setImgs(r))
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      // Retour (Échap, X, Retour arrière, B) : on referme.
      if (!e.repeat && isBackKey(e)) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  const have = BADGES.map((_, i) => flags.includes(base + i))
  const count = have.filter(Boolean).length
  return (
    <MenuFrame z={40} backdrop="bg-black/80" className="items-center">
      <h2 className="text-lg font-bold">{tr('Carte Dresseur', 'Trainer card')}{card ? ` — ${card.name}` : ''}</h2>
      {card && (
        <div className="grid w-full max-w-xl grid-cols-5 gap-2 text-center">
          {[
            [tr('Temps de jeu', 'Play time'), hours(card.playSeconds)],
            [tr('Argent', 'Money'), `${num(card.money)} ₽`],
            [tr('Badges', 'Badges'), `${count}/8`],
            [tr('Captures', 'Caught'), num(card.caught)],
            [tr('Pas', 'Steps'), num(card.steps)]
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-700 bg-slate-900/80 px-2 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">{label}</div>
              <div className="text-base font-bold text-slate-100">{value}</div>
            </div>
          ))}
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-300">{tr('🏅 Boîte à badges', '🏅 Badge Case')}</h3>
      <div className="grid w-full max-w-xl flex-1 grid-cols-4 content-center gap-3">
        {BADGES.map((b, i) => (
          <div
            key={b.name}
            title={have[i] ? b.name : '???'}
            className={`flex flex-col items-center gap-2 rounded-xl border p-3 ${have[i] ? 'border-amber-400/60 bg-slate-800' : 'border-slate-700 bg-slate-950/60'}`}
          >
            <div className="flex h-16 w-16 items-center justify-center">
              {imgs[i] ? (
                <img
                  src={imgs[i] as string}
                  alt={have[i] ? b.name : tr('Emplacement vide', 'Empty slot')}
                  draggable={false}
                  style={{
                    imageRendering: 'pixelated',
                    width: 64,
                    height: 64,
                    // pas gagné : silhouette sombre (le contour du badge reste visible)
                    filter: have[i] ? 'none' : 'brightness(0) opacity(0.35)'
                  }}
                />
              ) : (
                <span className="block h-12 w-12 rounded-full border-2 border-dashed border-slate-600" />
              )}
            </div>
            <span className={`text-center text-xs ${have[i] ? 'text-slate-100' : 'text-slate-500'}`}>{have[i] ? b.name : '???'}</span>
            <span className="text-center text-[10px] text-slate-500">{have[i] ? tr(`Obtenu de ${b.leader}`, `Won from ${b.leader}`) : tr('Emplacement vide', 'Empty slot')}</span>
          </div>
        ))}
      </div>
      <button type="button" tabIndex={-1} onClick={onClose} className="rounded-lg bg-slate-700 px-4 py-1 text-sm hover:bg-slate-600">
        {tr('Fermer', 'Close')}
      </button>
    </MenuFrame>
  )
}

import { useState } from 'react'
import { tr } from '@shared/lang/tr'

// Menu développeur : concours d'essai avec le 1er monstre de l'équipe, dans la fenêtre du jeu (partie Émeraude ouverte).
const CATEGORIES = [
  ['Sang-froid', 'Cool'],
  ['Beauté', 'Beauty'],
  ['Grâce', 'Cute'],
  ['Intelligence', 'Smart'],
  ['Robustesse', 'Tough']
]
const RANKS = [
  ['Normal', 'Normal'],
  ['Super', 'Super'],
  ['Hyper', 'Hyper'],
  ['Maître', 'Master']
]
const box = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-2 py-1 text-sm outline-none focus:border-amber-400'

export default function ContestTestPanel() {
  const [category, setCategory] = useState(0)
  const [rank, setRank] = useState(0)
  return (
    <section className="rounded-xl bg-slate-900 p-3">
      <h2 className="mb-2 font-semibold text-slate-300">{tr('Concours d\'essai (Émeraude, 1er monstre de l\'équipe)', 'Test contest (Emerald, first party member)')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <select className={box} value={category} onChange={(e) => setCategory(Number(e.target.value))}>
          {CATEGORIES.map((c, i) => <option key={c[1]} value={i}>{tr(c[0], c[1])}</option>)}
        </select>
        <select className={box} value={rank} onChange={(e) => setRank(Number(e.target.value))}>
          {RANKS.map((c, i) => <option key={c[1]} value={i}>{tr(c[0], c[1])}</option>)}
        </select>
        <button type="button" className="rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-1 text-sm font-semibold hover:border-slate-500" onClick={() => window.api.contestDev({ category, rank })}>
          {tr('Lancer', 'Start')}
        </button>
      </div>
    </section>
  )
}

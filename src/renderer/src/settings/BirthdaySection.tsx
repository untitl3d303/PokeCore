// Réglages > Partie : « Mon anniversaire », que certains personnages fêtent (la DS le lisait dans ses réglages).
import { useState } from 'react'
import { tr } from '@shared/lang/tr'
import { getBirthday, saveBirthday, type Birthday } from './birthdayStore'
import { Section } from './Section'

const box = 'rounded-lg bg-slate-700 px-3 py-1 text-sm text-slate-100'
// 2024 est bissextile : le 29 février reste possible
const lastDay = (month: number): number => (month ? new Date(2024, month, 0).getDate() : 31)

export default function BirthdaySection() {
  const [b, setB] = useState<Birthday>(getBirthday)
  const set = (next: Birthday): void => {
    const fixed = { ...next, day: Math.min(next.day, lastDay(next.month)) }
    setB(fixed)
    saveBirthday(fixed)
  }
  return (
    <Section title={tr('Mon anniversaire', 'My birthday')} help={tr('Reste sur ce PC. Vide : aucun personnage ne le fête.', 'Stays on this PC. Empty: nobody celebrates it.')}>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={tr('Jour', 'Day')} className={box} value={b.day} onChange={(e) => set({ ...b, day: Number(e.target.value) })}>
          <option value={0}>{tr('Jour', 'Day')}</option>
          {Array.from({ length: lastDay(b.month) }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label={tr('Mois', 'Month')} className={box} value={b.month} onChange={(e) => set({ ...b, month: Number(e.target.value) })}>
          <option value={0}>{tr('Mois', 'Month')}</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i + 1} value={i + 1}>{new Date(2024, i, 1).toLocaleString(tr('fr-FR', 'en-US'), { month: 'long' })}</option>
          ))}
        </select>
      </div>
    </Section>
  )
}

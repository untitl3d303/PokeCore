// Étape « Parties » : une colonne par partie, ses sauvegardes et « Nouvelle partie » (région et règles choisies dessous).
import { useState, type ReactNode } from 'react'
import { REGIONS, type Region } from '@shared/game'
import type { SlotSummary } from '@shared/mon'
import type { GameRules } from '@shared/rules'
import { tr } from '@shared/lang/tr'
import RulesPanel from '../settings/RulesPanel'
import { NEW_SLOT, playTime } from '../SlotPicker'
import Modal from '../ui/Modal'
import { Opt } from './TwinSteps'

export const regionName = (r: Region): string => REGIONS.find((x) => x.id === r)?.name ?? 'Kanto'

export interface Choice {
  slot: string // NEW_SLOT = nouvelle partie
  region: Region // pour une nouvelle partie
  rules: GameRules | null
}

interface Props {
  title: string
  who: string
  slots: SlotSummary[]
  choice: Choice
  onChoice: (c: Choice) => void
  blockOf: (s: SlotSummary) => string | null // raison de ne pas pouvoir l'ouvrir
  regions: Region[] // jouables avec les ROM présentes
  noRules?: boolean // « Ensemble » : les règles se choisissent dans le salon
  children?: ReactNode
}

export default function TwinSaves({ title, who, slots, choice, onChoice, blockOf, regions, noRules, children }: Props) {
  const [rules, setRules] = useState(false)
  const fresh = choice.slot === NEW_SLOT
  return (
    <div className="hud-panel tw-who">
      <h3>{title} <span>{who}</span></h3>
      {children}
      {slots.map((s) => {
        const no = blockOf(s)
        return (
          <button key={s.id} type="button" tabIndex={-1} disabled={!!no} aria-pressed={choice.slot === s.id} className="mp-card tw-card" onClick={() => onChoice({ ...choice, slot: s.id })}>
            <span className="tw-t">
              <span className="mp-name">{s.trainerName}</span> <span className="tw-time">⏱ {playTime(s.playSeconds)}</span>
              <small>🏅 {s.badges}/8 · {regionName(s.region)}{no ? ` · ${no}` : ''}</small>
            </span>
          </button>
        )
      })}
      <button type="button" tabIndex={-1} aria-pressed={fresh} disabled={!regions.length} className="mp-create tw-new" onClick={() => onChoice({ ...choice, slot: NEW_SLOT })}>
        <span className="mp-title">+ {tr('Nouvelle partie', 'New game')}</span>
      </button>
      {fresh && (
        <>
          <div className="tw-seg">
            {regions.map((r) => <Opt key={r} on={choice.region === r} onClick={() => onChoice({ ...choice, region: r })}>{regionName(r)}</Opt>)}
          </div>
          {!noRules && <div className="tw-line tw-mid">
            <button type="button" tabIndex={-1} className="tw-plain" disabled={!choice.rules} onClick={() => setRules(true)}>{tr('Règles de la partie', 'Game rules')}</button>
            <span className="tw-sub">{tr('Difficulté, mode, Shiny, Random...', 'Difficulty, mode, Shiny, Random...')}</span>
          </div>}
        </>
      )}
      {rules && choice.rules && (
        <Modal title={`${tr('Règles de la partie', 'Game rules')} : ${title}`} wide onClose={() => setRules(false)}>
          <RulesPanel region={choice.region} value={choice.rules} onChange={(p) => onChoice({ ...choice, rules: { ...choice.rules!, ...p } })} />
        </Modal>
      )}
    </div>
  )
}

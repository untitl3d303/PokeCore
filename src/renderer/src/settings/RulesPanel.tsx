import { useState } from 'react'
import { DIFFICULTIES, difficultyInfo } from '@shared/difficulty'
import { MODES, type Region } from '@shared/game'
import { defaultLevelCaps, playerLevelCap, regionLevelCaps } from '@shared/coop/levelCap'
import { cleanShinyOdds, NORMAL_SHINY, SHINY_STEPS, shinyLabel, type GameRules } from '@shared/rules'
import { defaultRandom } from '@shared/randomizer/options'
import RandomPanel from './RandomPanel'
import NuzlockePanel from './NuzlockePanel'
import ShinyHuntPanel from './ShinyHuntPanel'
import { tr } from '@shared/lang/tr'

// Règles de la partie : le MÊME menu en solo (lanceur), dans le salon coop et dans Paramètres > Partie.
export const chip = (on: boolean, off = false): string =>
  `rounded-xl border-2 px-4 py-1.5 text-sm font-semibold ${off ? 'cursor-not-allowed opacity-40' : ''} ${
    on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'
  }`

interface Props {
  value: GameRules
  region?: Region // niveaux max par défaut de cette région (Kanto si absente)
  onChange: (patch: Partial<GameRules>) => void
  coop?: boolean // Soul Link et « tirage par joueur » seulement en coop
  readOnly?: boolean // invité du salon : voit les règles de l'hôte
  modeLocked?: boolean // partie déjà commencée (Paramètres > Partie)
  randomLocked?: boolean // partie déjà commencée : Random figé à la création
  capNow?: number | null // Paramètres > Partie : niveau maximum en ce moment (undefined = pas affiché)
}

export default function RulesPanel({ value, onChange, coop = false, readOnly = false, modeLocked = false, randomLocked = false, capNow, region }: Props) {
  const caps = regionLevelCaps(value.levelCaps, region)
  const bonus = difficultyInfo(value.difficulty).levelBonus // Difficile / Hardcore : le plafond monte avec les adversaires
  const harder = bonus.some((b) => b > 0)
  const [custom, setCustom] = useState(!SHINY_STEPS.includes(value.shinyOdds))
  const set = (p: Partial<GameRules>): void => {
    if (!readOnly) onChange(p)
  }
  const Btn = ({ on, off, onClick, children, title }: { on: boolean; off?: boolean; onClick: () => void; children: React.ReactNode; title?: string }) => (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={on}
      title={title}
      disabled={readOnly || off}
      className={chip(on, off)}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick()
      }}
    >
      {children}
    </button>
  )
  const diff = DIFFICULTIES.find((d) => d.id === value.difficulty)
  const mode = MODES.find((m) => m.id === value.mode)

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <Row label={tr('Mode', 'Mode')}>
        {MODES.map((m) => (
          <Btn key={m.id} on={value.mode === m.id} off={modeLocked || (m.coop && !coop)} title={m.coop && !coop ? tr('Seulement en coop', 'Co-op only') : m.description} onClick={() => set({ mode: m.id })}>
            {m.name}
          </Btn>
        ))}
      </Row>
      {mode && <Help>{mode.description}</Help>}

      <Row label={tr('Difficulté', 'Difficulty')}>
        {DIFFICULTIES.map((d) => (
          <Btn key={d.id} on={value.difficulty === d.id} onClick={() => set({ difficulty: d.id })}>
            {d.name}
          </Btn>
        ))}
      </Row>
      {diff && <Help>{diff.description}</Help>}

      <Row label={tr('Taux de Shiny', 'Shiny rate')}>
        {SHINY_STEPS.map((o) => (
          <Btn key={o} on={!custom && value.shinyOdds === o} onClick={() => { setCustom(false); set({ shinyOdds: o }) }}>
            {shinyLabel(o)}{o === NORMAL_SHINY ? tr(' (normal)', ' (normal)') : ''}
          </Btn>
        ))}
        <Btn on={custom} onClick={() => setCustom(true)}>{tr('Autre', 'Other')}</Btn>
        {custom && (
          <label className="flex items-center gap-2 text-sm text-slate-300">
            {tr('1 sur', '1 in')}
            <input
              type="number"
              min={1}
              max={65536}
              tabIndex={-1}
              disabled={readOnly}
              value={value.shinyOdds}
              onChange={(e) => set({ shinyOdds: cleanShinyOdds(Number(e.target.value), value.shinyOdds) })}
              className="w-24 rounded-lg bg-slate-800 px-2 py-1 text-slate-100"
            />
          </label>
        )}
        <Btn on={value.shinyPerfectIvs} title={tr('Un {#Mon} Shiny obtenu a ses 6 IV à 31 (le maximum)', 'A Shiny {#Mon} you obtain has all 6 IVs at 31 (the maximum)')} onClick={() => set({ shinyPerfectIvs: !value.shinyPerfectIvs })}>
          {value.shinyPerfectIvs ? '☑' : '☐'} {tr('Shiny IV parfaits', 'Perfect-IV Shiny')}
        </Btn>
      </Row>
      <Help>{tr('Chance qu’un {#Mon} sauvage soit Shiny. Les amis proches donnent encore un bonus en coop.', 'Chance that a wild {#Mon} is Shiny. Close friends still give a bonus in co-op.')}</Help>

      <Row label={tr('Options', 'Options')}>
        <Btn on={value.levelCap} onClick={() => set({ levelCap: !value.levelCap })}>
          {value.levelCap ? '☑' : '☐'} {tr('Niveau maximum', 'Level cap')}
        </Btn>
        <Btn
          on={!!value.random}
          off={randomLocked}
          title={randomLocked ? tr('Fixé à la création de la partie', 'Fixed when the game was created') : undefined}
          onClick={() => set({ random: value.random ? null : defaultRandom() })}
        >
          {value.random ? '☑' : '☐'} Random
        </Btn>
        <Btn on={value.permadeath} off={modeLocked} title={modeLocked ? tr('Fixé au début de la partie', 'Fixed when the game started') : tr('Un {#Mon} K.O. meurt : il est perdu à tout jamais', 'A fainted {#Mon} dies: it is lost forever')} onClick={() => set({ permadeath: !value.permadeath })}>
          {value.permadeath ? '☑' : '☐'} {tr('Mode K.O.', 'Faint mode')}
        </Btn>
        <Btn on={value.trainerReset} title={tr('Les dresseurs battus peuvent être rebattus 6 h plus tard', 'Defeated Trainers can be battled again 6 h later')} onClick={() => set({ trainerReset: !value.trainerReset })}>
          {value.trainerReset ? '☑' : '☐'} {tr('Dresseurs reset', 'Trainer reset')}
        </Btn>
      </Row>
      {value.trainerReset && (
        <Help>
          {tr(
            'Dresseurs reset : 6 h après ta victoire, un dresseur battu veut sa revanche (« ! » au-dessus de sa tête). Va lui parler pour le rebattre. Décoché : comme le jeu d’origine.',
            'Trainer reset: 6 h after your win, a defeated Trainer wants a rematch (“!” above their head). Talk to them to battle again. Unchecked: like the original game.'
          )}
        </Help>
      )}
      {value.levelCap && (
        <Help>
          {tr(
            'Plafonne le niveau selon les badges : l’XP en trop est perdue, le Super Bonbon s’arrête aussi au maximum. En Difficile et Hardcore, le plafond monte du même bonus que les adversaires.',
            'Caps the level according to Badges: extra EXP is lost, Rare Candies also stop at the cap. On Hard and Hardcore, the cap rises by the same bonus as opponents.'
          )}
        </Help>
      )}
      {value.levelCap && (
        <div className="flex flex-col gap-2 pl-[7.5rem]">
          {capNow !== undefined && capNow !== null && (
            <p className="text-sm text-slate-200">{tr('Niveau maximum en ce moment : ', 'Level cap right now: ')}<strong>{capNow}</strong></p>
          )}
          <div className="flex flex-wrap gap-2">
            {caps.map((lv, i) => (
              <label key={i} className="flex flex-col items-center text-xs text-slate-400">
                {i === 0 ? tr('0 badge', '0 Badges') : tr(`${i} badge${i > 1 ? 's' : ''}`, `${i} Badge${i > 1 ? 's' : ''}`)}
                <input
                  type="number"
                  min={1}
                  max={100}
                  tabIndex={-1}
                  disabled={readOnly}
                  value={lv}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    if (!Number.isFinite(n) || n < 1) return
                    set({ levelCaps: caps.map((x, j) => (j === i ? Math.min(100, Math.round(n)) : x)) })
                  }}
                  className="w-14 rounded-lg bg-slate-800 px-1 py-1 text-center text-slate-100"
                />
                {harder && <strong className="mt-0.5 text-sm text-[var(--accent)]">→ {playerLevelCap(i, caps, bonus)}</strong>}
              </label>
            ))}
            <Btn on={false} onClick={() => set({ levelCaps: [...defaultLevelCaps(region)] })}>{tr('Par défaut', 'Default')}</Btn>
          </div>
          {harder && (
            <p className="text-xs text-slate-400">{tr('→ : niveau maximum réel, avec le bonus de la difficulté choisie.', '→: actual level cap, with the bonus of the chosen difficulty.')}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">{tr('En multi :', 'In multiplayer:')}</span>
            <Btn on={value.capRule === 'own'} onClick={() => set({ capRule: 'own' })}>{tr('Mes badges', 'My Badges')}</Btn>
            <Btn on={value.capRule === 'team'} title={tr('Le joueur qui a le moins de badges décide pour tous', 'The player with the fewest Badges decides for everyone')} onClick={() => set({ capRule: 'team' })}>
              {tr('Le plus en retard', 'Furthest behind')}
            </Btn>
          </div>
        </div>
      )}
      {value.permadeath && <Help>{tr('Mode K.O. : un {#Mon} K.O. meurt et il est perdu à tout jamais.', 'Faint mode: a fainted {#Mon} dies and is lost forever.')}</Help>}
      {value.mode === 'nuzlocke' && (
        <>
          {modeLocked && <Help>{tr('Règles du Nuzlocke : fixées au début de la partie.', 'Nuzlocke rules: fixed when the game started.')}</Help>}
          <NuzlockePanel value={value.nuzlocke} coop={coop} readOnly={readOnly || modeLocked} onChange={(n) => set({ nuzlocke: n })} />
        </>
      )}
      {value.mode === 'shinyhunt' && (
        <>
          {modeLocked && <Help>{tr('Réglages du Shiny Hunt : fixés au début de la partie.', 'Shiny Hunt settings: fixed when the game started.')}</Help>}
          <ShinyHuntPanel value={value.shinyHunt} odds={value.shinyOdds} coop={coop} teams={coop && value.teams} readOnly={readOnly || modeLocked} onChange={(s) => set({ shinyHunt: s })} />
        </>
      )}

      {coop && (
        <Row label={tr('Équipes', 'Teams')}>
          <Btn on={value.teams} title={tr('Jusqu’à 4 équipes de 2 joueurs', 'Up to 4 teams of 2 players')} onClick={() => set({ teams: !value.teams })}>
            {value.teams ? '☑' : '☐'} {tr('Jouer en équipes', 'Play in teams')}
          </Btn>
        </Row>
      )}
      {coop && value.teams && (
        <Help>
          {tr(
            'Équipes de 2 (4 équipes max) : captures annoncées seulement aux alliés, chat d’équipe, pas de PvP entre alliés, classement par équipe en Shiny Hunt Rival.',
            'Teams of 2 (4 teams max): catches announced only to allies, team chat, no PvP between allies, team ranking in Shiny Hunt Rival.'
          )}
        </Help>
      )}

      {coop && (
        <Row label="PvP">
          <Btn on={value.pvp} title={tr('Combat automatique quand deux joueurs se croisent du regard', 'Automatic battle when two players look at each other')} onClick={() => set({ pvp: !value.pvp })}>
            {value.pvp ? '☑' : '☐'} PvP
          </Btn>
        </Row>
      )}
      {coop && value.pvp && (
        <Help>
          {tr(
            'PvP : après avoir reçu le {#Dex}, deux joueurs qui se croisent du regard (5 cases max) se battent. Le gagnant prend 10 000 ₽ au perdant (ou tout ce qu’il a).',
            'PvP: after receiving the {#Dex}, two players who look at each other (5 tiles max) battle. The winner takes ₽10,000 from the loser (or everything they have).'
          )}
        </Help>
      )}
      {randomLocked && <Help>{tr(`Random : fixé à la création de la partie${value.random ? '' : ' (aucun)'}.`, `Random: fixed when the game was created${value.random ? '' : ' (none)'}.`)}</Help>}

      {value.random && (
        <RandomPanel value={value.random} coop={coop} readOnly={readOnly || randomLocked} onChange={(r) => set({ random: r })} />
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      {children}
    </div>
  )
}

function Help({ children }: { children: React.ReactNode }) {
  return <p className="-mt-1 pl-[7.5rem] text-xs text-slate-400">{children}</p>
}

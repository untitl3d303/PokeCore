import { useState } from 'react'
import { DIFFICULTIES, difficultyInfo, type Difficulty } from '@shared/difficulty'
import { MODES, type GameMode, type Region } from '@shared/game'
import { defaultLevelCaps, playerLevelCap, regionLevelCaps } from '@shared/coop/levelCap'
import { cleanShinyOdds, coopModePatch, isCoopMode, SHINY_STEPS, type GameRules } from '@shared/rules'
import { defaultRandom } from '@shared/randomizer/options'
import RandomPanel from './RandomPanel'
import BattleRulesCard, { useUltraReady } from './BattleRulesCard'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { hasRecentGens } from '@shared/battleRules'
import NuzlockePanel from './NuzlockePanel'
import ShinyHuntPanel from './ShinyHuntPanel'
import { tr } from '@shared/lang/tr'

// Règles de la partie : le MÊME menu en solo (lanceur), dans le salon coop et dans Paramètres > Partie.
// Fiches HUD (maquette C, step 574) : style dans assets/hudRules.css.
export const chip = (on: boolean, off = false): string =>
  `rounded-xl border-2 px-4 py-1.5 text-sm font-semibold ${off ? 'cursor-not-allowed opacity-40' : ''} ${
    on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'
  }`

// Petite note à droite de chaque choix (l'explication complète reste sous la liste)
const MODE_NOTE: Partial<Record<GameMode, () => string>> = {
  classic: () => tr('sans règle spéciale', 'no special rules'),
  nuzlocke: () => tr('1 capture par zone', '1 catch per area'),
  shinyhunt: () => tr('{#Dex} de Shiny', 'Shiny {#Dex}')
}
const DIFF_NOTE: Record<Difficulty, () => string> = {
  normal: () => tr('niveaux et IA d’origine', 'original levels and AI'),
  hard: () => tr('+1 niveau tous les 2 badges', '+1 level every 2 Badges'),
  hardcore: () => tr('+1 niveau par badge', '+1 level per Badge')
}

interface Props {
  value: GameRules
  region?: Region // niveaux max par défaut de cette région (Kanto si absente)
  others?: { name: string; gens?: number[] }[] // salon : ROM des autres joueurs (Random)
  onChange: (patch: Partial<GameRules>) => void
  coop?: boolean // Soul Link et « tirage par joueur » seulement en coop
  readOnly?: boolean // invité du salon : voit les règles de l'hôte
  modeLocked?: boolean // partie déjà commencée (Paramètres > Partie)
  randomLocked?: boolean // partie déjà commencée : Random figé à la création
  capNow?: number | null // Paramètres > Partie : niveau maximum en ce moment (undefined = pas affiché)
  battleLocked?: boolean // règle de combat montrée sans pouvoir la changer
}

export default function RulesPanel({ value, onChange, coop = false, readOnly = false, modeLocked = false, randomLocked = false, capNow, region, others, battleLocked }: Props) {
  const ultra = useUltraReady()
  const caps = regionLevelCaps(value.levelCaps, region)
  const bonus = difficultyInfo(value.difficulty).levelBonus // Difficile / Hardcore : le plafond monte avec les adversaires
  const harder = bonus.some((b) => b > 0)
  const [custom, setCustom] = useState(!SHINY_STEPS.includes(value.shinyOdds))
  const set = (p: Partial<GameRules>): void => {
    if (!readOnly) onChange(p)
  }
  type BtnProps = { on: boolean; off?: boolean; onClick: () => void; children?: React.ReactNode; title?: string }
  // Ligne de liste (rp-it) ou case penchée (rp-seg / rp-text)
  const Btn = ({ on, off, onClick, children, title, kind = 'rp-it' }: BtnProps & { kind?: string }) => (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={on}
      title={title}
      disabled={readOnly || off}
      className={`${kind} ${off ? 'rp-off' : ''}`}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick()
      }}
    >
      {children}
    </button>
  )
  const Opt = ({ note, label, ...p }: BtnProps & { note?: string; label: React.ReactNode }) => (
    <Btn {...p}>
      <i className="rp-led" />
      {label}
      {note && <span className="rp-note">{note}</span>}
    </Btn>
  )
  const diff = DIFFICULTIES.find((d) => d.id === value.difficulty)
  const mode = MODES.find((m) => m.id === value.mode)

  return (
    <div className="rp">
      <div className="rp-grid">
        <Card title={tr('Mode', 'Mode')}>
          <div className="rp-list">
            {MODES.map((m) => (
              <Btn key={m.id} on={value.mode === m.id} off={modeLocked || (m.coop && !coop)} title={m.coop && !coop ? tr('Seulement en coop', 'Co-op only') : m.description} onClick={() => set({ mode: m.id })}>
                {m.name}
                <span className="rp-note">{MODE_NOTE[m.id]?.()}</span>
              </Btn>
            ))}
          </div>
          {mode && <Help>{mode.description}</Help>}
        </Card>

        <Card title={tr('Difficulté', 'Difficulty')}>
          <div className="rp-list">
            {DIFFICULTIES.map((d) => (
              <Btn key={d.id} on={value.difficulty === d.id} title={d.description} onClick={() => set({ difficulty: d.id })}>
                {d.name}
                <span className="rp-note">{DIFF_NOTE[d.id]?.()}</span>
              </Btn>
            ))}
          </div>
          {diff && <Help>{diff.description}</Help>}
        </Card>

        <Card title={tr('Taux de Shiny', 'Shiny rate')} sub={tr('1 sur', '1 in')}>
          <div className="rp-chips">
            {SHINY_STEPS.map((o) => (
              <Btn key={o} kind="rp-seg" on={!custom && value.shinyOdds === o} onClick={() => { setCustom(false); set({ shinyOdds: o }) }}>
                {o}
              </Btn>
            ))}
            <Btn kind="rp-seg" on={custom} onClick={() => setCustom(true)}>{tr('Autre', 'Other')}</Btn>
          </div>
          {custom && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
              {tr('1 sur', '1 in')}
              <input
                type="number"
                min={1}
                max={65536}
                tabIndex={-1}
                disabled={readOnly}
                value={value.shinyOdds}
                onChange={(e) => set({ shinyOdds: cleanShinyOdds(Number(e.target.value), value.shinyOdds) })}
                className="w-24"
              />
            </label>
          )}
          <div className="rp-list mt-2">
            <Opt
              on={value.shinyPerfectIvs}
              label={tr('Shiny IV parfaits', 'Perfect-IV Shiny')}
              note={tr('6 IV à 31', '6 IVs at 31')}
              title={tr('Un {#Mon} Shiny obtenu a ses 6 IV à 31 (le maximum)', 'A Shiny {#Mon} you obtain has all 6 IVs at 31 (the maximum)')}
              onClick={() => set({ shinyPerfectIvs: !value.shinyPerfectIvs })}
            />
          </div>
          {coop && value.shinyBonus && <Help>{tr('Doublé quand un ami est dans la même zone (fiche Coop).', 'Doubled when a friend is in the same area (Co-op card).')}</Help>}
        </Card>

        <Card title={tr('Options', 'Options')} className={coop ? 'rp-span2' : 'rp-wide'}>
          <div className="rp-cols rp-cols2">
            <Opt on={value.levelCap} label={tr('Niveau maximum', 'Level cap')} note={tr('selon les badges', 'by Badges')} onClick={() => set({ levelCap: !value.levelCap })} />
            <Opt
              on={!!value.random}
              off={randomLocked}
              label="Random"
              title={randomLocked ? tr('Fixé à la création de la partie', 'Fixed when the game was created') : undefined}
              onClick={() => set({ random: value.random ? null : defaultRandom() })}
            />
            <Opt
              on={value.permadeath}
              off={modeLocked}
              label={tr('Mode K.O.', 'Faint mode')}
              note={tr('K.O. = perdu', 'fainted = lost')}
              title={modeLocked ? tr('Fixé au début de la partie', 'Fixed when the game started') : tr('Un {#Mon} K.O. meurt : il est perdu à tout jamais', 'A fainted {#Mon} dies: it is lost forever')}
              onClick={() => set({ permadeath: !value.permadeath })}
            />
            <Opt
              on={value.trainerReset}
              label={tr('Dresseurs reset', 'Trainer reset')}
              note={tr('revanche après 6 h', 'rematch after 6 h')}
              title={tr('Les dresseurs battus peuvent être rebattus 6 h plus tard', 'Defeated Trainers can be battled again 6 h later')}
              onClick={() => set({ trainerReset: !value.trainerReset })}
            />
          </div>
          {value.trainerReset && (
            <Help>
              {tr(
                'Dresseurs reset : 6 h après ta victoire, un dresseur battu veut sa revanche (« ! » au-dessus de sa tête). Va lui parler pour le rebattre. Décoché : comme le jeu d’origine.',
                'Trainer reset: 6 h after your win, a defeated Trainer wants a rematch (“!” above their head). Talk to them to battle again. Unchecked: like the original game.'
              )}
            </Help>
          )}
          {value.permadeath && <Help>{tr('Mode K.O. : un {#Mon} K.O. meurt et il est perdu à tout jamais.', 'Faint mode: a fainted {#Mon} dies and is lost forever.')}</Help>}
          {randomLocked && <Help>{tr(`Random : fixé à la création de la partie${value.random ? '' : ' (aucun)'}.`, `Random: fixed when the game was created${value.random ? '' : ' (none)'}.`)}</Help>}
        </Card>
        {GEN7_PLAYABLE && <BattleRulesCard value={value} ready={ultra} started={modeLocked || randomLocked} readOnly={readOnly || !!battleLocked} onChange={(b) => set({ battleRules: b })} onMega={(mega) => set({ mega })} />}
        {coop && (
          <Card title={tr('Coop', 'Co-op')}>
            <Opt
              on={isCoopMode(value)}
              label={tr('Mode coop', 'Co-op mode')}
              note={tr('avancer ensemble', 'progress together')}
              title={tr('Équipes, PvP et bonus entre amis proches', 'Teams, PvP and bonuses between nearby friends')}
              onClick={() => set(coopModePatch(!isCoopMode(value)))}
            />
            {isCoopMode(value) && (
            <div className="rp-subs">
              <Opt on={value.teams} label={tr('Jouer en équipes', 'Play in teams')} note={tr('4 équipes de 2 max', 'up to 4 teams of 2')} title={tr('Jusqu’à 4 équipes de 2 joueurs', 'Up to 4 teams of 2 players')} onClick={() => set({ teams: !value.teams })} />
              <Opt on={value.pvp} label="PvP" note={tr('combat au regard', 'battle on eye contact')} title={tr('Combat automatique quand deux joueurs se croisent du regard', 'Automatic battle when two players look at each other')} onClick={() => set({ pvp: !value.pvp })} />
              <Opt on={value.xpBonus} label={tr('Bonus XP ×2', 'EXP bonus ×2')} note={tr('ami dans la zone', 'friend in the area')} onClick={() => set({ xpBonus: !value.xpBonus })} />
              <Opt on={value.shinyBonus} label={tr('Bonus Shiny ×2', 'Shiny bonus ×2')} note={tr('ami dans la zone', 'friend in the area')} onClick={() => set({ shinyBonus: !value.shinyBonus })} />
            </div>
            )}
            {(value.xpBonus || value.shinyBonus) && (
              <Help>
                {tr(
                  'Bonus de proximité : actifs quand un ami est sur la même route ou dans la même ville que toi (bâtiments compris).',
                  'Proximity bonus: active when a friend is on the same route or in the same town as you (buildings included).'
                )}
              </Help>
            )}
            {value.teams && (
              <Help>
                {tr(
                  'Équipes de 2 (4 équipes max) : captures annoncées seulement aux alliés, chat d’équipe, pas de PvP entre alliés, classement par équipe en Shiny Hunt Rival.',
                  'Teams of 2 (4 teams max): catches announced only to allies, team chat, no PvP between allies, team ranking in Shiny Hunt Rival.'
                )}
              </Help>
            )}
            {value.pvp && (
              <Help>
                {tr(
                  'PvP : après avoir reçu le {#Dex}, deux joueurs qui se croisent du regard (5 cases max) se battent. Le gagnant prend 10 000 ₽ au perdant (ou tout ce qu’il a).',
                  'PvP: after receiving the {#Dex}, two players who look at each other (5 tiles max) battle. The winner takes ₽10,000 from the loser (or everything they have).'
                )}
              </Help>
            )}
          </Card>
        )}
      </div>

      {value.levelCap && (
        <Card title={tr('Niveau maximum', 'Level cap')} sub={tr('selon les badges', 'by Badges')}>
          {capNow !== undefined && capNow !== null && (
            <p className="mb-2 text-sm text-slate-300">{tr('Niveau maximum en ce moment : ', 'Level cap right now: ')}<strong className="text-white">{capNow}</strong></p>
          )}
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div className="rp-caps">
              {caps.map((lv, i) => (
                <label key={i} className="rp-cap">
                  {i} B
                  <input
                    type="number"
                    min={1}
                    max={100}
                    tabIndex={-1}
                    disabled={readOnly}
                    title={i === 0 ? tr('0 badge', '0 Badges') : tr(`${i} badge${i > 1 ? 's' : ''}`, `${i} Badge${i > 1 ? 's' : ''}`)}
                    value={lv}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (!Number.isFinite(n) || n < 1) return
                      set({ levelCaps: caps.map((x, j) => (j === i ? Math.min(100, Math.round(n)) : x)) })
                    }}
                  />
                  {harder && <strong>→ {playerLevelCap(i, caps, bonus)}</strong>}
                </label>
              ))}
              <Btn kind="rp-text" on={false} onClick={() => set({ levelCaps: [...defaultLevelCaps(region)] })}>↺ {tr('Par défaut', 'Default')}</Btn>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rp-sub">{tr('En multi', 'Multi')}</span>
              <Btn kind="rp-seg" on={value.capRule === 'own'} onClick={() => set({ capRule: 'own' })}>{tr('Mes badges', 'My Badges')}</Btn>
              <Btn kind="rp-seg" on={value.capRule === 'team'} title={tr('Le joueur qui a le moins de badges décide pour tous', 'The player with the fewest Badges decides for everyone')} onClick={() => set({ capRule: 'team' })}>
                {tr('Le plus en retard', 'Furthest behind')}
              </Btn>
            </div>
          </div>
          <Help>
            {tr(
              'L’XP en trop est perdue, le Super Bonbon s’arrête aussi au maximum. En Difficile et Hardcore, le plafond monte du même bonus que les adversaires.',
              'Extra EXP is lost, Rare Candies also stop at the cap. On Hard and Hardcore, the cap rises by the same bonus as opponents.'
            )}
            {harder && tr(' → : niveau maximum réel, avec ce bonus.', ' →: actual level cap, with this bonus.')}
          </Help>
        </Card>
      )}

      {value.mode === 'nuzlocke' && (
        <Card title="Nuzlocke">
          <NuzlockePanel value={value.nuzlocke} coop={coop} readOnly={readOnly || modeLocked} onChange={(n) => set({ nuzlocke: n })} />
          {modeLocked && <Help>{tr('Règles du Nuzlocke : fixées au début de la partie.', 'Nuzlocke rules: fixed when the game started.')}</Help>}
        </Card>
      )}
      {value.mode === 'shinyhunt' && (
        <Card title="Shiny Hunt">
          <ShinyHuntPanel value={value.shinyHunt} odds={value.shinyOdds} coop={coop} teams={coop && value.teams} readOnly={readOnly || modeLocked} onChange={(s) => set({ shinyHunt: s })} />
          {modeLocked && <Help>{tr('Réglages du Shiny Hunt : fixés au début de la partie.', 'Shiny Hunt settings: fixed when the game started.')}</Help>}
        </Card>
      )}


      {value.random && (
        <Card title="Random">
          <RandomPanel value={value.random} others={others} coop={coop} readOnly={readOnly || randomLocked} onChange={(r) => set({ random: r, ...(!modeLocked && ultra && !hasRecentGens(value.random) && hasRecentGens(r) ? { battleRules: 'ultra' as const } : {}) })} />
        </Card>
      )}
    </div>
  )
}

function Card({ title, sub, className = '', children }: { title: string; sub?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rp-card ${className}`}>
      <h4>
        {title}
        {sub && <em>{sub}</em>}
      </h4>
      {children}
    </section>
  )
}

function Help({ children }: { children: React.ReactNode }) {
  return <p className="rp-help">{children}</p>
}

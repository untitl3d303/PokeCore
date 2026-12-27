import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { BattleAction } from '@shared/battle'
import { duelCertifiable, stakeLabel, untoken, type DuelState, type Stake } from '@shared/coop/duel'
import type { GameNames } from '@shared/names'
import { audio } from '../audio'
import { useMenuNav } from '../ui/useMenuNav'
import { attachDuels, battleAct, cancel, closeBattle, dismiss, respond, setReady, setRules, setStake, useDuel } from '../net/duelService'
import BattleScreen from './BattleScreen'
import KeyButtons from './KeyButtons'
import { currentLocation } from './saveLocation'

interface Props {
  group: number
  index: number
  blocked: boolean // combat, évolution... : une proposition reçue attend la fin
  onOpenChange: (open: boolean) => void // préparation ou combat en cours : le joueur ne bouge plus
}

const btn = 'rounded px-3 py-1 text-sm font-semibold disabled:opacity-40'

// Noms d'espèces / d'objets : jetons traduits avec la ROM du joueur (rien de la ROM ne passe par le réseau).
let namesCache: GameNames | null = null
function useTx(): (t: string) => string {
  const [names, setNames] = useState<GameNames | null>(namesCache)
  useEffect(() => {
    if (!namesCache) void window.api.getNames().then((n) => setNames((namesCache = n)))
  }, [])
  return (t) => untoken(t, names)
}

// Combat entre joueurs : proposition reçue, fenêtre de réglages et de mises, écran de combat, résultat.
export default function DuelLayer({ group, index, blocked, onOpenChange }: Props) {
  const d = useDuel()
  const s = d.state
  const open = d.battle || (!!s && ['setup', 'starting', 'battle'].includes(s.phase))
  const [confirmRun, setConfirmRun] = useState(false)
  const tx = useTx()

  useEffect(() => attachDuels(currentLocation), [])
  useEffect(() => onOpenChange(open), [open, onOpenChange])
  // musique de combat de dresseur pendant le combat, la carte reprend la sienne après
  useEffect(() => {
    if (!d.battle) return
    void audio.battleMusic(-1)
    return () => void audio.restoreMapMusic(group, index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.battle])

  const act = (a: BattleAction): void => {
    if (a.type === 'run') return setConfirmRun(true) // FUITE = abandon : on demande d'abord
    battleAct(a)
  }
  const other = s ? s.players[d.side === 0 ? 1 : 0] : ''

  return (
    <>
      {d.incoming && !blocked && (
        <Panel>
          <p className="mb-3 text-base">
            <b>{d.incoming.from}</b> {tr('propose un combat !', 'is challenging you to a battle!')}
          </p>
          <KeyButtons
            calm
            onBack={() => void respond(false)}
            items={[
              { label: tr('Accepter', 'Accept'), className: `${btn} bg-emerald-600`, run: () => void respond(true) },
              { label: tr('Refuser', 'Decline'), className: `${btn} bg-slate-600`, run: () => void respond(false) }
            ]}
          />
        </Panel>
      )}
      {s && s.phase === 'proposed' && d.side === 0 && (
        <Panel>
          <p className="mb-3">{tr('En attente de la réponse de', 'Waiting for a reply from')} <b>{other}</b>…</p>
          <KeyButtons calm onBack={() => cancel('quit')} items={[{ label: tr('Annuler', 'Cancel'), className: `${btn} bg-slate-600`, run: () => cancel('quit') }]} />
        </Panel>
      )}
      {s && (s.phase === 'setup' || s.phase === 'starting') && !d.battle && <SetupWindow />}
      {d.battle && (
        <div className="fixed inset-0 z-[60] bg-black">
          <BattleScreen
            group={group}
            index={index}
            onTallGrass={false}
            pvp={{ view: d.view, act }}
            onClose={() => {
              setConfirmRun(false)
              closeBattle()
            }}
          />
          {d.view?.waiting && !d.view.result && (
            <div className="pointer-events-none fixed left-1/2 top-3 z-[61] -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-sm text-white">
              En attente de {other}…
            </div>
          )}
          {!d.view && (
            <div className="fixed inset-0 z-[61] flex items-center justify-center text-white">{tr('Préparation du combat…', 'Preparing the battle…')}</div>
          )}
          {confirmRun && (
            <Panel z="z-[95]">
              <p className="mb-3">{tr(`Abandonner le combat ? ${other} gagnera les mises.`, `Forfeit the battle? ${other} will win the stakes.`)}</p>
              <KeyButtons
                start={1}
                onBack={() => setConfirmRun(false)}
                items={[
                  { label: tr('Abandonner', 'Forfeit'), className: `${btn} bg-rose-600`, run: () => { setConfirmRun(false); battleAct({ type: 'run' }) } },
                  { label: tr('Continuer', 'Continue'), className: `${btn} bg-slate-600`, run: () => setConfirmRun(false) }
                ]}
              />
            </Panel>
          )}
        </div>
      )}
      {d.notice && !d.battle && (
        <Panel>
          <p className="mb-3 whitespace-pre-line">{tx(d.notice)}</p>
          <KeyButtons calm onBack={dismiss} items={[{ label: 'OK', className: `${btn} bg-emerald-600`, run: dismiss }]} />
        </Panel>
      )}
    </>
  )
}

function Panel({ children, z = 'z-[85]' }: { children: React.ReactNode; z?: string }) {
  return (
    <div className={`fixed inset-0 ${z} flex items-center justify-center bg-black/60 text-white`}>
      <div className="w-[min(92vw,420px)] rounded-lg border border-slate-600 bg-slate-900 p-4 shadow-xl">{children}</div>
    </div>
  )
}

// Liste déroulante choisie : gauche / droite passent au choix voisin (la manette ne sait pas ouvrir la liste du système).
function turnSelect(el: Element | null, step: 1 | -1): boolean {
  if (!(el instanceof HTMLSelectElement) || el.disabled) return false
  let i = el.selectedIndex + step
  while (el.options[i]?.disabled) i += step
  if (el.options[i]) {
    el.selectedIndex = i
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  return true
}

// Fenêtre de réglages : le proposeur règle, l'autre voit en direct ; chacun choisit sa mise ; les deux valident.
function SetupWindow() {
  const d = useDuel()
  const tx = useTx()
  const s = d.state as DuelState
  const me = d.side
  const them = me === 0 ? 1 : 0
  const host = me === 0
  const starting = s.phase === 'starting'
  const locked = starting || s.ready[me]
  const root = useRef<HTMLDivElement>(null)
  useMenuNav(root, {
    priority: 20,
    onBack: () => !starting && cancel('quit'),
    onKey: (_e, a) => (a === 'left' || a === 'right') && turnSelect(document.activeElement, a === 'left' ? -1 : 1)
  })
  return (
    <div ref={root} className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 text-white">
      <div className="w-[min(94vw,560px)] rounded-lg border border-slate-600 bg-slate-900 p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{tr(`Combat contre ${s.players[them]}`, `Battle against ${s.players[them]}`)}</h2>
          <span className={`rounded px-2 py-0.5 text-xs ${duelCertifiable(s) ? 'bg-emerald-700' : 'bg-amber-700'}`}>
            {duelCertifiable(s) ? tr('Certifiable', 'Certifiable') : tr('Non certifiable', 'Not certifiable')}
          </span>
        </div>

        <section className="mb-3 rounded bg-slate-800 p-3">
          <h3 className="mb-2 text-sm font-semibold text-slate-300">{tr('Règles', 'Rules')} {host ? '' : tr(`(choisies par ${s.players[0]})`, `(set by ${s.players[0]})`)}</h3>
          <div className="mb-2 flex items-center gap-2 text-sm">
            <span className="w-32">{tr('Limite de niveau', 'Level cap')}</span>
            <select data-nav
              className="rounded bg-slate-700 px-2 py-1"
              disabled={!host || starting}
              value={s.rules.levelCap === null ? 'none' : 'cap'}
              onChange={(e) => setRules({ ...s.rules, levelCap: e.target.value === 'none' ? null : 50 })}
            >
              <option value="none">{tr('Aucune', 'None')}</option>
              <option value="cap">{tr('Niveau max', 'Max level')}</option>
            </select>
            {s.rules.levelCap !== null && (
              <input
                type="number"
                min={1}
                max={100}
                className="w-20 rounded bg-slate-700 px-2 py-1"
                disabled={!host || starting}
                value={s.rules.levelCap}
                onChange={(e) => setRules({ ...s.rules, levelCap: Number(e.target.value) || 1 })}
              />
            )}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="w-32">{tr('Objets tenus', 'Held items')}</span>
            <select data-nav
              className="rounded bg-slate-700 px-2 py-1"
              disabled={!host || starting}
              value={s.rules.items ? 'yes' : 'no'}
              onChange={(e) => setRules({ ...s.rules, items: e.target.value === 'yes' })}
            >
              <option value="yes">{tr('Autorisés', 'Allowed')}</option>
              <option value="no">{tr('Interdits', 'Banned')}</option>
            </select>
          </div>
          {s.rules.levelCap !== null && <p className="mt-1 text-xs text-slate-400">{tr(`Les {#Mon} plus forts sont ramenés au niveau ${s.rules.levelCap} pour ce combat seulement.`, `Stronger {#Mon} are brought down to level ${s.rules.levelCap} for this battle only.`)}</p>}
        </section>

        <section className="mb-3 grid grid-cols-2 gap-3">
          <div className="rounded bg-slate-800 p-3">
            <h3 className="mb-2 text-sm font-semibold text-slate-300">{tr('Ta mise', 'Your stake')} {s.ready[me] && <span className="text-emerald-400">{tr('✓ validé', '✓ confirmed')}</span>}</h3>
            <StakePicker stake={s.stakes[me]} disabled={locked} tx={tx} />
          </div>
          <div className="rounded bg-slate-800 p-3">
            <h3 className="mb-2 text-sm font-semibold text-slate-300">
              {tr(`Mise de ${s.players[them]}`, `${s.players[them]}'s stake`)} {s.ready[them] && <span className="text-emerald-400">{tr('✓ validé', '✓ confirmed')}</span>}
            </h3>
            <p className="text-sm">{tx(stakeLabel(s.stakes[them]))}</p>
          </div>
        </section>

        {d.error && <p className="mb-2 text-sm text-rose-400">{d.error}</p>}
        <p className="mb-3 text-xs text-slate-400">
          {starting
            ? tr('Sauvegarde et préparation du combat…', 'Saving and preparing the battle…')
            : tr(
                'Le gagnant reçoit les deux mises. Changer une règle ou une mise annule les validations. La partie est sauvegardée avant le combat ; quitter ou se déconnecter = abandon.',
                'The winner gets both stakes. Changing a rule or a stake cancels the confirmations. The game is saved before the battle; leaving or disconnecting = forfeit.'
              )}
        </p>
        <div className="flex justify-end gap-2">
          {!starting && (
            <button className={`${btn} ${s.ready[me] ? 'bg-slate-600' : 'bg-emerald-600'}`} onClick={() => void setReady(!s.ready[me])}>
              {s.ready[me] ? tr('Annuler la validation', 'Cancel confirmation') : tr('Valider', 'Confirm')}
            </button>
          )}
          <button className={`${btn} bg-rose-700`} disabled={starting} onClick={() => cancel('quit')}>{tr('Annuler le combat', 'Cancel the battle')}</button>
        </div>
      </div>
    </div>
  )
}

function StakePicker({ stake, disabled, tx }: { stake: Stake; disabled: boolean; tx: (t: string) => string }) {
  const { assets } = useDuel()
  const [amount, setAmount] = useState(stake.kind === 'money' ? stake.amount : 100)
  const [count, setCount] = useState(stake.kind === 'item' ? stake.count : 1)
  if (!assets) return <p className="text-sm text-slate-400">{tr('Chargement…', 'Loading…')}</p>
  const kind = stake.kind
  return (
    <div className="flex flex-col gap-2 text-sm">
      <select data-nav
        className="rounded bg-slate-700 px-2 py-1"
        disabled={disabled}
        value={kind}
        onChange={(e) => {
          const k = e.target.value
          if (k === 'none') void setStake({ kind: 'none' })
          else if (k === 'money') void setStake({ kind: 'money', amount: Math.max(1, Math.min(amount, assets.money)) })
          else if (k === 'mon' && assets.pc[0]) void setStake({ kind: 'mon', uid: assets.pc[0].uid, name: assets.pc[0].name, level: assets.pc[0].level, dexNum: assets.pc[0].dexNum, shiny: assets.pc[0].shiny })
          else if (k === 'item' && assets.items[0]) void setStake({ kind: 'item', key: assets.items[0].key, name: assets.items[0].name, count: 1 })
        }}
      >
        <option value="none">{tr('Rien', 'Nothing')}</option>
        <option value="mon" disabled={assets.pc.length === 0}>{tr('Un {#Mon} du PC', 'A {#Mon} from the PC')}</option>
        <option value="money" disabled={assets.money <= 0}>{tr("De l'argent", 'Money')} ({assets.money} ₽)</option>
        <option value="item" disabled={assets.items.length === 0}>{tr('Un objet du Sac', 'An item from the Bag')}</option>
      </select>
      {stake.kind === 'mon' && (
        <select data-nav
          className="rounded bg-slate-700 px-2 py-1"
          disabled={disabled}
          value={stake.uid}
          onChange={(e) => {
            const m = assets.pc.find((p) => p.uid === e.target.value)
            if (m) void setStake({ kind: 'mon', uid: m.uid, name: m.name, level: m.level, dexNum: m.dexNum, shiny: m.shiny })
          }}
        >
          {assets.pc.map((m) => (
            <option key={m.uid} value={m.uid}>
              {tx(m.name)} {tr('N.', 'Lv.')}{m.level}{m.shiny ? ' ★' : ''}
            </option>
          ))}
        </select>
      )}
      {stake.kind === 'money' && (
        <input
          type="number"
          min={1}
          max={assets.money}
          className="rounded bg-slate-700 px-2 py-1"
          disabled={disabled}
          value={amount}
          onChange={(e) => setAmount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
          onBlur={() => void setStake({ kind: 'money', amount })}
        />
      )}
      {stake.kind === 'item' && (
        <div className="flex gap-2">
          <select data-nav
            className="min-w-0 flex-1 rounded bg-slate-700 px-2 py-1"
            disabled={disabled}
            value={stake.key}
            onChange={(e) => {
              const it = assets.items.find((i) => i.key === e.target.value)
              if (it) void setStake({ kind: 'item', key: it.key, name: it.name, count: 1 })
            }}
          >
            {assets.items.map((i) => (
              <option key={i.key} value={i.key}>
                {tx(i.name)} (×{i.count})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            className="w-16 rounded bg-slate-700 px-2 py-1"
            disabled={disabled}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            onBlur={() => void setStake({ ...stake, count })}
          />
        </div>
      )}
    </div>
  )
}

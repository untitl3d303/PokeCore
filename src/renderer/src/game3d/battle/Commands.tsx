// Le choix du tour : Attaque, équipe, fuite ; attaques avec Méga-Évolution et capacité Z ; cible en double.
import { useEffect, useState } from 'react'
import type { MoveChoice7, Request7, SlotChoice7, Target7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { advance, back, free } from './choice'
import Party from './Party'
import { BTN, categoryText, effectText, seg, typeColor, typeName } from './ui'
import type { FieldView } from './view'

export interface CommandsProps {
  request: Request7
  view: FieldView
  onChoose(choices: SlotChoice7[]): void
  onRun(): void
  /** touche retour : rendu à l'écran quand il n'y a rien à annuler ici */
  backRef: React.MutableRefObject<(() => boolean) | null>
}

type Menu = 'root' | 'moves' | 'party' | { move: MoveChoice7; targets: Target7[] }

export default function Commands({ request, view, onChoose, onRun, backRef }: CommandsProps): React.JSX.Element | null {
  const [done, setDone] = useState<SlotChoice7[]>([])
  const [menu, setMenu] = useState<Menu>('root')
  const [mega, setMega] = useState(false)
  const [z, setZ] = useState(false)
  useEffect(() => {
    setDone([])
    setMenu('root')
    setMega(false)
    setZ(false)
  }, [request])

  const { choices, next } = advance(request, done)
  const slot = next >= 0 ? request.slots[next] : null
  // une Méga et une capacité Z par tour
  const usedMega = choices.some((c) => c.type === 'move' && c.mega)
  const usedZ = choices.some((c) => c.type === 'move' && c.z)
  const usedUltra = choices.some((c) => c.type === 'move' && c.ultra)
  // l'évolution demandée avec l'attaque : Ultra-Explosion (Necrozma) ou Méga-Évolution
  const form = !mega ? {} : slot?.canUltra ? { ultra: true } : { mega: true }

  const pick = (choice: SlotChoice7): void => {
    const after = advance(request, [...choices, choice])
    setMenu('root')
    setMega(false)
    setZ(false)
    if (after.next < 0) onChoose(after.choices)
    else setDone(after.choices)
  }

  backRef.current = () => {
    if (menu !== 'root') {
      setMenu(typeof menu === 'object' ? 'moves' : 'root')
      return true
    }
    if (done.length) {
      setDone(back(request, done))
      return true
    }
    return false
  }

  // tout se passe : aucune place n'a à décider
  useEffect(() => {
    if (next < 0 && !done.length) onChoose(choices)
  }, [request])
  if (!slot) return null

  const forced = slot.kind === 'switch'
  const name = slot.who?.name ?? ''
  const useMove = (move: MoveChoice7): void => {
    const info = z && move.zMove ? move.zMove : move
    const base: SlotChoice7 = { type: 'move', move: move.index, ...(z && move.zMove ? { z: true } : form) }
    if (info.needsTarget && info.targets.length > 1) setMenu({ move, targets: info.targets })
    else pick(info.needsTarget ? { ...base, target: info.targets[0]?.loc } : base)
  }

  if (forced || menu === 'party')
    return (
      <Party
        title={forced ? tr(`Qui envoyer à la place de ${name || '…'} ?`, `Who replaces ${name || '…'}?`) : tr('Changer de {#Mon}', 'Switch {#Mon}')}
        team={view.teams.p1}
        allowed={free(slot, choices).map((s) => s.uid)}
        onPick={(uid) => pick({ type: 'switch', uid })}
        onBack={forced ? null : () => setMenu('root')}
      />
    )

  if (typeof menu === 'object') {
    const info = z && menu.move.zMove ? menu.move.zMove : menu.move
    return (
      <div className="flex h-full flex-col justify-center gap-2">
        <div className="text-sm font-bold text-slate-200">{tr(`${info.name} : sur qui ?`, `${info.name}: on whom?`)}</div>
        <div className="grid grid-cols-2 gap-2">
          {menu.targets.map((t) => (
            <button
              key={t.loc}
              type="button"
              data-target={t.loc}
              onClick={() => pick({ type: 'move', move: menu.move.index, target: t.loc, ...(z ? { z: true } : form) })}
              className={`${BTN} flex flex-col items-start`}
            >
              <span>
                {t.who.name} {t.who.side === 'p1' && <span className="text-xs text-slate-400">({tr('allié', 'ally')})</span>}
              </span>
              <span className="text-xs text-amber-300">{effectText(t.effect) || ' '}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setMenu('moves')} className={`${BTN} self-end`}>
          {tr('Retour', 'Back')}
        </button>
      </div>
    )
  }

  if (menu === 'moves') {
    const zPossible = !usedZ && slot.moves.some((m) => m.zMove && !m.disabled)
    return (
      <div className="flex h-full flex-col justify-center gap-2">
        <div className="grid grid-cols-2 gap-2">
          {slot.moves.map((m) => {
            const zMove = z ? m.zMove : null
            const effects = [...new Set(m.targets.filter((t) => t.who.side === 'p2').map((t) => effectText(t.effect)))].filter(Boolean)
            return (
              <button
                key={m.index}
                type="button"
                data-move={m.index}
                disabled={m.disabled || (z && !m.zMove)}
                onClick={() => useMove(m)}
                className="hud-btn flex min-h-[4.5rem] min-w-0 flex-col normal-case tracking-normal items-stretch rounded-xl border-l-8 bg-slate-800 px-3 py-1 text-left text-slate-100 hover:bg-slate-700 disabled:opacity-35"
                style={{ borderLeftColor: typeColor(m.type), whiteSpace: 'normal' }}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-bold leading-tight">{zMove ? zMove.name : m.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-300">
                    {tr('PP', 'PP')} {m.pp}/{m.maxPp}
                  </span>
                </span>
                <span className="flex items-baseline gap-2 text-[11px]">
                  <span className="shrink-0 text-slate-400">
                    <span className="mr-1 rounded px-1 font-bold text-white" style={{ background: typeColor(m.type) }}>
                      {typeName(m.type)}
                    </span>
                    {m.category === 'Status' ? categoryText(m.category) : m.power > 1 && !zMove ? m.power : categoryText(m.category)}
                  </span>
                </span>
                {/* l'efficacité a sa ligne : jamais coupée */}
                <span data-effect className={`text-[11px] font-semibold leading-tight ${effects[0] === effectText('super') ? 'text-emerald-300' : 'text-amber-300'}`}>{effects.join(' / ')}</span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          {((slot.canMega && !usedMega) || (slot.canUltra && !usedUltra)) && (
            <button type="button" data-mega aria-pressed={mega} onClick={() => (setMega(!mega), setZ(false))} className={seg(mega)}>
              {slot.canUltra ? tr('Ultra-Explosion', 'Ultra Burst') : tr('Méga-Évolution', 'Mega Evolution')}
            </button>
          )}
          {zPossible && (
            <button type="button" data-z aria-pressed={z} onClick={() => (setZ(!z), setMega(false))} className={seg(z)}>
              {tr('Capacité Z', 'Z-Move')}
            </button>
          )}
          <button type="button" onClick={() => setMenu('root')} className={`${BTN} ml-auto`}>
            {tr('Retour', 'Back')}
          </button>
        </div>
      </div>
    )
  }

  const big = 'hud-btn rounded-2xl px-4 py-3 text-lg font-extrabold text-white'
  return (
    <div className="flex h-full flex-col justify-center gap-2">
      <div className="text-sm font-bold text-slate-200">{tr(`Que doit faire ${name} ?`, `What should ${name} do?`)}</div>
      <button type="button" data-cmd="fight" data-nav-default onClick={() => setMenu('moves')} className={`${big} bg-rose-600 hover:bg-rose-500`}>
        {tr('Attaque', 'Fight')}
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" data-cmd="party" disabled={!free(slot, choices).length} onClick={() => setMenu('party')} className={`${big} bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40`}>
          {tr('{#MON}', '{#MON}')}
        </button>
        <button type="button" data-cmd="run" onClick={onRun} className={`${big} bg-sky-700 hover:bg-sky-600`}>
          {tr('Abandonner', 'Forfeit')}
        </button>
      </div>
      {done.length > 0 && (
        <button type="button" onClick={() => setDone(back(request, done))} className={`${BTN} self-end`}>
          {tr('Retour', 'Back')}
        </button>
      )}
    </div>
  )
}

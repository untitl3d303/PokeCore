import { useCallback, useEffect, useRef, useState } from 'react'
import type { TeamMonView } from '@shared/team'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import ItemIcon from './ItemIcon'
import MenuFrame from './MenuFrame'
import EvolutionScreen from './EvolutionScreen'
import MoveLearnPanel from './MoveLearnPanel'
import type { PendingLearn } from '@shared/moveLearn'
import type { EvoInfo } from '@shared/evolution'
import { bikeOfKey } from '@shared/bike'
import { rodOfItem, type Rod } from '@shared/fishing'
import { VS_SEEKER_ITEM } from '@shared/vsSeeker'
import { POKEBLOCK_CASE_ITEM, WAILMER_PAIL_ITEM } from '@shared/pokeblockCase'
import BlockCaseScreen from './BlockCaseScreen'

interface Props {
  onClose: () => void
  onTeleport?: (t: { group: number; index: number; x: number; y: number }) => void // Corde Sortie
  onBike?: (key: string) => void // vélo (Bicyclette, Course, Cross) : le Sac se ferme et le joueur monte / descend
  onFish?: (rod: Rod) => void // Cannes : le Sac se ferme et le joueur pêche (ou le refus s'affiche sur la carte)
  onVsSeeker?: () => void // Cherche VS : le Sac se ferme et l'objet s'utilise sur la carte
  onPail?: () => void // Arrosoir (Émeraude) : le Sac se ferme et l'objet s'utilise devant l'arbre à baies
  initialKey?: string // objet assigné : ouvre le sac directement sur lui, prêt à choisir le monstre
  // mode choix (script) : Sac bloqué sur une poche ; onPick(numéro d'objet) = choisi, onPick(null) = annulé
  choose?: { pocket: number; onPick: (num: number | null) => void }
}

interface BagItem {
  id: string
  num: number
  name: string
  count: number
  usable: boolean
  pocket: number
  field?: boolean // s'utilise sans choisir de monstre
  desc?: string // description de la ROM
  compat?: ('apte' | 'non' | 'connue')[] // CT/CS : aptitude de chaque équipier
}

const COMPAT_LABEL = {
  get apte() { return tr('APTE', 'ABLE') },
  get non() { return tr('PAS APTE', 'UNABLE') },
  get connue() { return tr('APPRIS', 'LEARNED') }
}
const COMPAT_CLASS = { apte: 'text-emerald-400', non: 'text-rose-400', connue: 'text-slate-400' } as const

const POCKETS: { id: number; readonly label: string }[] = [
  { id: 6, get label() { return tr('Soins', 'Medicine') } },
  { id: 1, get label() { return tr('Objets', 'Items') } },
  { id: 3, get label() { return tr('{#Ball}s', '{#Ball}s') } },
  { id: 4, get label() { return tr('CT / CS', 'TMs / HMs') } },
  { id: 5, get label() { return tr('Baies', 'Berries') } },
  { id: 2, get label() { return tr('Objets rares', 'Key Items') } }
]

// Sac du joueur : on choisit un objet de soin, puis le monstre à soigner.
export default function BagScreen({ onClose, onTeleport, onBike, onFish, onVsSeeker, onPail, initialKey, choose }: Props) {
  const [all, setAll] = useState<BagItem[] | null>(null)
  const [pocket, setPocket] = useState(() => (choose ? Math.max(0, POCKETS.findIndex((x) => x.id === choose.pocket)) : 0)) // indice dans POCKETS
  const [team, setTeam] = useState<TeamMonView[]>([])
  const [sel, setSel] = useState(0)
  const [target, setTarget] = useState<number | null>(null) // indice du monstre quand on choisit la cible
  const [msg, setMsg] = useState('')
  const [forgetOpts, setForgetOpts] = useState<string[] | null>(null) // CT : attaque à oublier
  const [forgetSel, setForgetSel] = useState(0)
  const [verb, setVerb] = useState(tr('Oublier', 'Forget'))
  const [quick, setQuick] = useState<string | null>(null) // objet assigné au bouton rapide
  const [bar, setBar] = useState<(string | null)[]>([]) // raccourcis 1 à 0 (clés du sac)
  const [started, setStarted] = useState(false)
  const [evo, setEvo] = useState<EvoInfo | null>(null)
  const [learn, setLearn] = useState<PendingLearn | null>(null) // Super Bonbon : attaques de niveau à proposer
  const [giving, setGiving] = useState(false) // on choisit un monstre pour lui faire tenir l'objet
  const [caseOpen, setCaseOpen] = useState(false) // Coffret à blocs ouvert par-dessus le Sac

  useEffect(() => {
    if (target === null) setGiving(false)
  }, [target])

  const refresh = useCallback(async () => {
    const [b, t] = await Promise.all([window.api.getBag(), window.api.getTeam()])
    setAll(b)
    setTeam(t)
    setQuick((await window.api.getQuickItem())?.id ?? null)
    setBar((await window.api.getHotbar()).map((h) => h?.id ?? null))
  }, [])

  const items = all ? all.filter((i) => i.pocket === POCKETS[pocket].id) : null
  useEffect(() => {
    if (items) setSel((s) => Math.min(s, Math.max(0, items.length - 1)))
  }, [items?.length])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // la ligne sélectionnée reste visible dans la liste
  const selRef = useRef<HTMLButtonElement | null>(null)
  const cur = items?.[sel]
  useEffect(() => {
    selRef.current?.scrollIntoView({ block: 'nearest' })
  }, [sel, pocket, items?.length])

  // ouverture par le bouton rapide : on se place sur l'objet assigné
  useEffect(() => {
    if (started || !initialKey || !all) return
    setStarted(true)
    const it = all.find((i) => i.id === initialKey)
    if (!it) return
    const p = POCKETS.findIndex((x) => x.id === it.pocket)
    if (p >= 0) {
      setPocket(p)
      setSel(all.filter((i) => i.pocket === it.pocket).findIndex((i) => i.id === initialKey))
      if (it.usable && !it.field) setTarget(0)
    }
  }, [all, initialKey, started])

  const useOn = useCallback(
    async (slot: number) => {
      const it = items?.[sel]
      if (!it) return
      if (giving) {
        const r = await window.api.giveItem(slot, it.id)
        setMsg(r.message)
        if (r.ok) {
          setTarget(null)
          setGiving(false)
          await refresh()
        }
        return
      }
      if (bikeOfKey(it.id) && onBike) {
        onBike(it.id)
        return
      }
      if (it.num === POKEBLOCK_CASE_ITEM && it.usable) {
        setCaseOpen(true)
        return
      }
      if (it.num === WAILMER_PAIL_ITEM && it.usable && onPail) {
        onPail()
        return
      }
      if (it.num === VS_SEEKER_ITEM && onVsSeeker) {
        onVsSeeker()
        return
      }
      const rod = rodOfItem(it.num)
      if (rod !== null && onFish) {
        onFish(rod)
        return
      }
      const res = await window.api.useBagItem(it.id, slot)
      setMsg(res.message)
      if (res.learn) setLearn(res.learn)
      if (res.teleport) {
        onTeleport?.(res.teleport)
        return
      }
      if (res.evo) {
        setEvo(res.evo)
        setTarget(null)
        await refresh()
      } else if (res.forget) {
        setVerb(res.verb ?? tr('Oublier', 'Forget'))
        setForgetOpts(res.forget)
        setForgetSel(0)
      } else if (res.ok) {
        setTarget(null)
        await refresh()
      }
    },
    [items, sel, refresh, onTeleport, onBike, onFish, onVsSeeker, onPail, giving]
  )

  const forgetPick = useCallback(
    async (i: number) => {
      const it = items?.[sel]
      if (!it || target === null) return
      const res = await window.api.useBagItem(it.id, target, i)
      setMsg(res.message)
      setForgetOpts(null)
      if (res.ok) {
        setTarget(null)
        await refresh()
      }
    },
    [items, sel, target, refresh]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (forgetOpts) {
        e.preventDefault()
        if (isBackKey(e)) setForgetOpts(null)
        else if (isConfirmKey(e.keyCode)) void forgetPick(forgetSel)
        else {
          const d = menuDirection(e.keyCode)
          if (d) setForgetSel((s) => (s + (d === 'up' || d === 'left' ? forgetOpts.length - 1 : 1)) % forgetOpts.length)
        }
        return
      }
      if (choose) {
        // mode choix (ex. planter une baie) : une seule poche, Entrée = choisir, B = annuler
        e.preventDefault()
        if (isBackKey(e)) choose.onPick(null)
        else if (items) {
          const dir = menuDirection(e.keyCode)
          if (dir === 'up' || dir === 'down') setSel((s) => Math.min(items.length - 1, Math.max(0, s + (dir === 'up' ? -1 : 1))))
          else if (isConfirmKey(e.keyCode) && items[sel]) choose.onPick(items[sel].num)
          else if (choose.pocket < 0 && (dir === 'left' || dir === 'right')) {
            setPocket((p) => (p + (dir === 'left' ? POCKETS.length - 1 : 1)) % POCKETS.length) // choix dans tout le Sac (dames de Nénucrique)
            setSel(0)
          }
        }
        return
      }
      if (isBackKey(e)) {
        if (target !== null) {
          setTarget(null)
          setGiving(false)
        } else onClose()
        return
      }
      if (!items) return
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        const step = dir === 'up' || dir === 'left' ? -1 : 1
        setMsg('')
        if (target !== null) setTarget(Math.min(team.length - 1, Math.max(0, target + step)))
        else if (dir === 'left' || dir === 'right') {
          setPocket((p) => (p + step + POCKETS.length) % POCKETS.length)
          setSel(0)
        } else setSel((s) => Math.min(items.length - 1, Math.max(0, s + step)))
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (target !== null) void useOn(target)
        else if (items[sel]?.usable && items[sel].field) void useOn(0)
        else if (items[sel]?.usable && team.length > 0) setTarget(0)
        else if (items[sel] && team.length > 0) {
          setGiving(true) // objet non utilisable : on le donne à tenir
          setTarget(0)
        } else if (items[sel]) setMsg(tr('Aucun {#Mon}.', 'No {#Mon}.'))
      } else if (e.key === 'g' || e.key === 'G') {
        if (target === null && items[sel] && team.length > 0) {
          setGiving(true)
          setTarget(0)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, items, team, sel, target, useOn, forgetOpts, forgetSel, forgetPick, choose])

  return (
    <MenuFrame>
      {caseOpen && <BlockCaseScreen onClose={() => setCaseOpen(false)} />}
      {learn && (
        <MoveLearnPanel
          uid={learn.uid}
          only={learn.moves}
          onDone={(m) => {
            setLearn(null)
            if (m) setMsg(m)
            void refresh()
          }}
        />
      )}
      {evo && !learn && (
        <EvolutionScreen
          evo={evo}
          onDone={(evolved, message) => {
            setEvo(null)
            setMsg(evolved ? message : '')
            void refresh()
          }}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-wide">{tr('Sac', 'Bag')}</h2>
        <div className="text-xs text-slate-400">
          {choose ? tr('↑↓ objet · Entrée choisir · B annuler', '↑↓ item · Enter choose · B cancel') : tr('←→ poche · ↑↓ objet · Entrée utiliser · B fermer', '←→ pocket · ↑↓ item · Enter use · B close')}
        </div>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => (choose ? choose.onPick(null) : onClose())}
          className="rounded-full bg-slate-800 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
        >
          ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {POCKETS.map((p, i) => (choose && choose.pocket >= 0 && p.id !== choose.pocket ? null : (
          <button
            key={p.id}
            type="button"
            tabIndex={-1}
            disabled={!!choose && choose.pocket >= 0}
            onClick={() => {
              setPocket(i)
              setSel(0)
              setTarget(null)
            }}
            className={`rounded-full px-4 py-1 text-sm font-medium transition-colors ${
              i === pocket ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {p.label}
          </button>
        )))}
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex w-2/5 flex-col gap-3">
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-800 to-slate-900 p-4 text-center">
            {cur ? (
              <>
                <ItemIcon n={cur.num} size={96} />
                <div className="text-lg font-semibold">{cur.name}</div>
                <div className="text-slate-400">{tr('Quantité', 'Quantity')} : × {cur.count}</div>
                {cur.desc && <p className="text-sm text-slate-300">{cur.desc}</p>}
                <div className="text-xs text-slate-500">{cur.usable ? tr('Utilisable', 'Usable') : tr('Non utilisable ici', 'Cannot be used here')}</div>
              </>
            ) : (
              <p className="text-slate-400">{items ? tr('Cette poche est vide.', 'This pocket is empty.') : tr('Chargement...', 'Loading...')}</p>
            )}
          </div>
          {choose && cur && (
            <button type="button" tabIndex={-1} className="rounded-xl bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-slate-950 hover:brightness-110" onClick={() => choose.onPick(cur.num)}>
              {tr('Choisir', 'Choose')}
            </button>
          )}
          {!choose && cur && team.length > 0 && (
            <button
              type="button"
              tabIndex={-1}
              className="rounded-xl bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700"
              onClick={() => {
                setGiving(true)
                setTarget(0)
              }}
            >
              {tr('🎁 Donner à un {#Mon} (G)', '🎁 Give to a {#Mon} (G)')}
            </button>
          )}
          {!choose && cur && (
            <button
              type="button"
              tabIndex={-1}
              className="rounded-xl bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700"
              onClick={() => void window.api.assignItem(quick === cur.id ? null : cur.id).then(refresh)}
            >
              {quick === cur.id ? tr('★ Bouton rapide (retirer)', '★ Quick button (remove)') : tr('☆ Assigner au bouton rapide', '☆ Assign to quick button')}
            </button>
          )}
          {!choose && cur && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-slate-400">{tr('Raccourci (touches 1 à 0) :', 'Shortcut (keys 1 to 0):')}</span>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: 10 }, (_, i) => {
                  const on = bar[i] === cur.id
                  return (
                    <button
                      key={i}
                      type="button"
                      tabIndex={-1}
                      title={on ? tr('Retirer de ce raccourci', 'Remove from this shortcut') : bar[i] ? tr('Remplacer ce raccourci', 'Replace this shortcut') : tr('Assigner à cette touche', 'Assign to this key')}
                      className={`h-7 w-7 rounded text-xs font-bold ${on ? 'bg-[var(--accent)] text-slate-950' : bar[i] ? 'bg-slate-700 text-slate-200' : 'bg-slate-800 text-slate-400'} hover:brightness-125`}
                      onClick={() => void window.api.setHotbar(i, on ? null : cur.id).then(refresh)}
                    >
                      {(i + 1) % 10}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {msg && <p className="text-sm text-[var(--accent)]">{msg}</p>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {forgetOpts ? (
            <div className="flex flex-col gap-1">
              {forgetOpts.map((m, i) => (
                <button
                  key={m + i}
                  type="button"
                  tabIndex={-1}
                  onClick={() => void forgetPick(i)}
                  className={`rounded-xl border-2 px-3 py-1 text-left text-sm ${i === forgetSel ? 'border-[var(--accent)] bg-slate-800' : 'border-transparent bg-slate-800/60'}`}
                >
                  {verb} {m}
                </button>
              ))}
              <button type="button" tabIndex={-1} onClick={() => setForgetOpts(null)} className="rounded-xl bg-slate-800/60 px-3 py-1 text-left text-sm text-slate-400">
                {tr('Annuler (Retour)', 'Cancel (Back)')}
              </button>
            </div>
          ) : target !== null ? (
            <>
              <div className="text-sm text-slate-400">{giving ? tr(`Donner ${cur?.name ?? ''} à quel {#Mon} ?`, `Give ${cur?.name ?? ''} to which {#Mon}?`) : tr('Sur quel {#Mon} ?', 'Use on which {#Mon}?')}</div>
              <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overflow-x-hidden pr-1">
                {team.map((m, i) => (
                  <button
                    key={m.uid}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      setTarget(i)
                      void useOn(i)
                    }}
                    className={`rounded-xl border-2 px-3 py-1 text-left text-sm ${
                      i === target ? 'border-[var(--accent)] bg-slate-800' : 'border-transparent bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-1 font-semibold">
                      <span className="min-w-0 flex-1 truncate">
                        {m.name} · {tr('N.', 'Lv.')}{m.level}
                      </span>
                      {!giving && cur?.compat?.[i] && <span className={`text-xs font-bold ${COMPAT_CLASS[cur.compat[i]]}`}>{COMPAT_LABEL[cur.compat[i]]}</span>}
                      {m.heldItemNum ? <ItemIcon n={m.heldItemNum} /> : null}
                    </div>
                    <div className="text-xs text-slate-400">
                      {tr('PV', 'HP')} {m.hp}/{m.stats.hp}
                      {m.status ? ` · ${m.status}` : ''}
                      {m.heldItem ? tr(` · tient ${m.heldItem}`, ` · holding ${m.heldItem}`) : ''}
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-3 py-2">
              {items?.map((it, i) => (
                <button
                  key={it.id}
                  ref={i === sel ? selRef : undefined}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    setSel(i)
                    setTarget(null)
                    setMsg('')
                  }}
                  style={{ transform: i === sel ? 'scale(1.04)' : 'scale(1)', transformOrigin: 'center' }}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-1 text-left text-sm transition-transform duration-150 ${
                    i === sel
                      ? 'border-[var(--accent)] bg-slate-800 font-semibold shadow-lg'
                      : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <ItemIcon n={it.num} />
                  <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  <span className="text-slate-400">× {it.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </MenuFrame>
  )
}

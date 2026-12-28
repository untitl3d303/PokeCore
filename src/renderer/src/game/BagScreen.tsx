import { useCallback, useEffect, useRef, useState } from 'react'
import type { TeamMonView } from '@shared/team'
import { tr } from '@shared/lang/tr'
import UnysBag from './unysBag'
import { useUnysKit } from './unysKit'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import ItemIcon from './ItemIcon'
import MenuFrame from './MenuFrame'
import EvolutionScreen from './EvolutionScreen'
import MoveLearnPanel from './MoveLearnPanel'
import type { PendingLearn } from '@shared/moveLearn'
import type { EvoInfo } from '@shared/evolution'
import { bikeOfKey } from '@shared/bike'
import { DOWSING_KEY } from '@shared/johtoDowsing'
import { JUICE_BOX_KEY } from '@shared/johtoJuice'
import { rodOfItem, type Rod } from '@shared/fishing'
import { VS_SEEKER_ITEM } from '@shared/vsSeeker'
import { POKEBLOCK_CASE_ITEM, WAILMER_PAIL_ITEM } from '@shared/pokeblockCase'
import { POFFIN_CASE_ITEM } from '@shared/sinnohPoffinBox'
import BlockCaseScreen from './BlockCaseScreen'
import JournalScreen from './JournalScreen'
import MonIcon from './MonIcon'
import './bag.css'

interface Props {
  onClose: () => void
  onTeleport?: (t: { group: number; index: number; x: number; y: number }) => void // Corde Sortie
  onTownMap?: () => void // objet Carte
  onBike?: (key: string) => void // vélo (Bicyclette, Course, Cross) : le Sac se ferme et le joueur monte / descend
  onFish?: (rod: Rod) => void // Cannes : le Sac se ferme et le joueur pêche (ou le refus s'affiche sur la carte)
  onVsSeeker?: () => void // Cherche VS : le Sac se ferme et l'objet s'utilise sur la carte
  onDowsing?: () => void // HeartGold : Cherch'Objet, idem
  onJuiceBox?: () => void // HeartGold : Boîte Noigrume, idem
  onPail?: () => void // Arrosoir (Émeraude) : le Sac se ferme et l'objet s'utilise devant l'arbre à baies
  onRuins?: (key: string) => boolean // vrai : le geste est pris par la carte
  onPoffins?: () => void // Boîte à Poffins (Platine) : le Sac se ferme et la boîte s'ouvre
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
  { id: 1, get label() { return tr('Objets', 'Items') } },
  { id: 6, get label() { return tr('Soins', 'Medicine') } },
  { id: 3, get label() { return tr('{#Ball}s', '{#Ball}s') } },
  { id: 4, get label() { return tr('CT / CS', 'TMs / HMs') } },
  { id: 5, get label() { return tr('Baies', 'Berries') } },
  { id: 2, get label() { return tr('Objets rares', 'Key Items') } }
]

// Sac du joueur : on choisit un objet de soin, puis le monstre à soigner.
const TOWN_MAP_ITEM = 361 // Carte : ouvre la carte de la région (Sinnoh)

export default function BagScreen({ onClose, onTownMap, onTeleport, onBike, onFish, onVsSeeker, onDowsing, onJuiceBox, onPail, onRuins, onPoffins, initialKey, choose }: Props) {
  const [all, setAll] = useState<BagItem[] | null>(null)
  const [pocket, setPocket] = useState(() => (choose ? Math.max(0, POCKETS.findIndex((x) => x.id === choose.pocket)) : 0)) // indice dans POCKETS
  const [team, setTeam] = useState<TeamMonView[]>([])
  const [sel, setSel] = useState(0)
  const [target, setTarget] = useState<number | null>(null) // indice du monstre quand on choisit la cible
  const [msg, setMsg] = useState('')
  const [forgetOpts, setForgetOpts] = useState<string[] | null>(null) // CT : attaque à oublier
  const [forgetSel, setForgetSel] = useState(0)
  const [verb, setVerb] = useState(tr('Oublier', 'Forget'))
  const [bar, setBar] = useState<(string | null)[]>([]) // raccourcis 1 à 0 (clés du sac)
  const [started, setStarted] = useState(false)
  const [evo, setEvo] = useState<EvoInfo | null>(null)
  const [learn, setLearn] = useState<PendingLearn | null>(null) // Super Bonbon : attaques de niveau à proposer
  const [giving, setGiving] = useState(false) // on choisit un monstre pour lui faire tenir l'objet
  const [caseOpen, setCaseOpen] = useState(false) // Coffret à blocs ouvert par-dessus le Sac
  const [journal, setJournal] = useState<string[] | null>(null) // pages du Journal de Platine

  useEffect(() => {
    if (target === null) setGiving(false)
  }, [target])

  const refresh = useCallback(async () => {
    const [b, t] = await Promise.all([window.api.getBag(), window.api.getTeam()])
    setAll(b)
    setTeam(t)
    setBar((await window.api.getHotbar()).map((h) => h?.id ?? null))
    return b
  }, [])

  // après un objet utilisé sur un monstre : on reste sur ce monstre pour en remettre un (Super Bonbon en boucle) ;
  // s'il n'en reste plus, retour à la liste (sinon le choix passerait sur un autre objet)
  const afterUse = useCallback(
    async (id: string) => {
      const b = await refresh()
      if (!b.some((i) => i.id === id && i.count > 0)) setTarget(null)
    },
    [refresh]
  )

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

  const unys = useUnysKit() // écrans de Blanc 2 (le clavier reste celui d'ici)
  const useOn = useCallback(
    async (slot: number) => {
      const it = items?.[sel]
      if (!it) return
      if (!giving && onRuins?.(it.id)) return // Johto : objet utilisé devant le mur des Ruines d'Alpha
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
      if (it.num === TOWN_MAP_ITEM && onTownMap) {
        onTownMap()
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
      if (it.num === POFFIN_CASE_ITEM && it.usable && onPoffins) {
        onPoffins()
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
      if (it.id === DOWSING_KEY && it.usable && onDowsing) {
        onDowsing()
        return
      }
      if (it.id === JUICE_BOX_KEY && it.usable && onJuiceBox) {
        onJuiceBox()
        return
      }
      const rod = rodOfItem(it.num)
      if (rod !== null && onFish) {
        onFish(rod)
        return
      }
      const res = await window.api.useBagItem(it.id, slot)
      if (res.journal) {
        setMsg('')
        setJournal(res.journal)
        return
      }
      setMsg(res.message)
      if (res.learn) setLearn(res.learn)
      if (res.teleport) {
        onTeleport?.(res.teleport)
        return
      }
      if (res.evo) {
        setEvo(res.evo)
        await afterUse(it.id)
      } else if (res.forget) {
        setVerb(res.verb ?? tr('Oublier', 'Forget'))
        setForgetOpts(res.forget)
        setForgetSel(0)
      } else if (res.ok) {
        if (it.field) {
          setTarget(null)
          await refresh()
        } else await afterUse(it.id)
      }
    },
    [items, sel, refresh, afterUse, onTeleport, onBike, onFish, onVsSeeker, onDowsing, onJuiceBox, onPail, onTownMap, onPoffins, giving]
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
      if (evo || learn || caseOpen || journal) return // évolution, attaque à apprendre ou Coffret ouverts par-dessus : ils gèrent les touches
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
      // touches 1 à 0 : l'objet choisi va directement sur ce raccourci (même touche = retiré)
      const digit = /^Digit(\d)$/.exec(e.code)
      if (digit && !e.repeat && !e.ctrlKey && !e.altKey && target === null && items[sel]) {
        e.preventDefault()
        const slot = (Number(digit[1]) + 9) % 10
        const id = items[sel].id
        void window.api.setHotbar(slot, bar[slot] === id ? null : id).then(refresh)
        return
      }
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
  }, [onClose, items, team, sel, target, useOn, forgetOpts, forgetSel, forgetPick, choose, evo, learn, caseOpen, journal, bar, refresh])

  const overlays = (
    <>
      {journal && <JournalScreen pages={journal} onClose={() => setJournal(null)} />}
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
    </>
  )

  if (unys)
    return (
      <>
        <UnysBag
          kit={unys}
          pockets={POCKETS.map((p) => p.label)}
          pocket={pocket}
          fixed={Boolean(choose && choose.pocket >= 0)}
          turnPocket={(d) => {
            setPocket((p) => (p + d + POCKETS.length) % POCKETS.length)
            setSel(0)
            setTarget(null)
          }}
          items={items ?? []}
          sel={sel}
          bar={bar}
          msg={msg}
          team={team}
          target={target}
          giving={giving}
          forget={forgetOpts}
          forgetSel={forgetSel}
          verb={verb}
          compatLabel={COMPAT_LABEL}
          pickItem={(i) => {
            setMsg('')
            setSel(i)
          }}
          use={() => (cur?.field ? void useOn(0) : team.length > 0 && setTarget(0))}
          give={() => {
            setGiving(true)
            setTarget(0)
          }}
          pickTarget={(i) => {
            setTarget(i)
            void useOn(i)
          }}
          forgetPick={(i) => void forgetPick(i)}
          cancel={() => {
            if (choose) choose.onPick(null)
            else if (forgetOpts) setForgetOpts(null)
            else if (target !== null) {
              setTarget(null)
              setGiving(false)
            } else onClose()
          }}
          choose={choose && cur ? () => choose.onPick(cur.num) : undefined}
        />
        {(learn || evo) && <div className="absolute inset-0 z-40">{overlays}</div>}
      </>
    )

  return (
    <MenuFrame className="bag2">
      {caseOpen && <BlockCaseScreen onClose={() => setCaseOpen(false)} />}
      {overlays}
      <div className="bag2-tabs flex shrink-0 items-center gap-1">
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
            aria-pressed={i === pocket}
            className={`bag2-pt ${i === pocket ? 'on' : ''}`}
          >
            {p.label}
          </button>
        )))}
        <span className="bag2-hint ml-auto mr-3 truncate">
          {choose ? tr('↑↓ objet · Entrée choisir · B annuler', '↑↓ item · Enter choose · B cancel') : tr('←→ poche · ↑↓ objet · 1-0 raccourci', '←→ pocket · ↑↓ item · 1-0 shortcut')}
        </span>
        <button type="button" tabIndex={-1} onClick={() => (choose ? choose.onPick(null) : onClose())} className="bag2-x shrink-0" aria-label={tr('Fermer', 'Close')}>
          ✕
        </button>
      </div>
      <div className="flex min-h-0 flex-1 gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {forgetOpts ? (
            <div className="flex flex-col gap-2">
              {forgetOpts.map((m, i) => (
                <button key={m + i} type="button" tabIndex={-1} onClick={() => void forgetPick(i)} className={`bag2-row h-11 ${i === forgetSel ? 'on' : ''}`}>
                  {verb} {m}
                </button>
              ))}
              <button type="button" tabIndex={-1} onClick={() => setForgetOpts(null)} className="bag2-row h-11 text-slate-400">
                {tr('Annuler (Retour)', 'Cancel (Back)')}
              </button>
            </div>
          ) : target !== null ? (
            <>
              <div className="bag2-h">{giving ? tr(`Donner ${cur?.name ?? ''} à quel {#Mon} ?`, `Give ${cur?.name ?? ''} to which {#Mon}?`) : tr('Sur quel {#Mon} ?', 'Use on which {#Mon}?')}</div>
              <div className="grid min-h-0 grid-cols-2 content-start gap-x-3 gap-y-2 overflow-y-auto overflow-x-hidden pr-1">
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
                    className={`bag2-row py-2 ${i === target ? 'on' : ''}`}
                  >
                    {m.egg ? <span className="h-8 w-8 shrink-0" /> : <MonIcon n={m.dex} form={m.form} />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1">
                        <span className="min-w-0 flex-1 truncate">
                          {m.name} · {tr('N.', 'Lv.')}{m.level}
                        </span>
                        {!giving && cur?.compat?.[i] && <span className={`text-xs font-bold ${COMPAT_CLASS[cur.compat[i]]}`}>{COMPAT_LABEL[cur.compat[i]]}</span>}
                        {m.heldItemNum ? <ItemIcon n={m.heldItemNum} /> : null}
                      </span>
                      <span className="block truncate text-xs font-normal text-slate-400">
                        {tr('PV', 'HP')} {m.hp}/{m.stats.hp}
                        {m.status ? ` · ${m.status}` : ''}
                        {m.heldItem ? tr(` · tient ${m.heldItem}`, ` · holding ${m.heldItem}`) : ''}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : items && items.length === 0 ? (
            <p className="bag2-hint pt-4">{tr('Cette poche est vide.', 'This pocket is empty.')}</p>
          ) : (
            // deux colonnes remplies de haut en bas : ↑↓ suivent l'ordre du Sac
            <div
              className="grid min-h-0 flex-1 content-start gap-x-3 gap-y-2 overflow-y-auto overflow-x-hidden pr-1"
              style={{ gridTemplateColumns: '1fr 1fr', gridAutoFlow: 'column', gridTemplateRows: `repeat(${Math.max(1, Math.ceil((items?.length ?? 0) / 2))}, 46px)` }}
            >
              {items?.map((it, i) => (
                <button
                  key={it.id}
                  ref={i === sel ? selRef : undefined}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    setMsg('')
                    // 2e clic sur l'objet déjà choisi = utiliser (comme Entrée) : liste des monstres ou effet direct
                    if (i === sel && !choose && it.usable) {
                      if (it.field) void useOn(0)
                      else if (team.length > 0) setTarget(0)
                      return
                    }
                    setSel(i)
                    setTarget(null)
                  }}
                  className={`bag2-row ${i === sel ? 'on' : ''}`}
                >
                  <ItemIcon n={it.num} size={32} />
                  <span className="min-w-0 flex-1 truncate">{it.name}</span>
                  <span className="q">× {it.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="bag2-card flex w-[34%] shrink-0 flex-col gap-3 overflow-y-auto overflow-x-hidden p-5">
          {cur ? (
            <>
              <div className="bag2-halo shrink-0">
                <ItemIcon n={cur.num} size={120} />
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-white">{cur.name}</div>
                <div className="bag2-lbl mt-1">
                  {tr('Quantité', 'Quantity')} × {cur.count}
                </div>
              </div>
              {cur.desc && <p className="text-center text-sm leading-relaxed text-slate-300">{cur.desc}</p>}
              <div className="bag2-lbl text-center">{cur.usable ? tr('Utilisable', 'Usable') : tr('Non utilisable ici', 'Cannot be used here')}</div>
            </>
          ) : (
            <p className="bag2-hint">{items ? tr('Cette poche est vide.', 'This pocket is empty.') : tr('Chargement...', 'Loading...')}</p>
          )}
          {choose && cur && (
            <button type="button" tabIndex={-1} className="bag2-pick" onClick={() => choose.onPick(cur.num)}>
              {tr('Choisir', 'Choose')}
            </button>
          )}
          <div className="flex-1" />
          {msg && <p className="text-center text-sm text-[var(--accent)]">{msg}</p>}
          {!choose && cur && (
            <>
              <div className="bag2-h">{tr('Raccourci', 'Shortcut')}</div>
              <div className="bag2-keys">
                {Array.from({ length: 10 }, (_, i) => {
                  const on = bar[i] === cur.id
                  return (
                    <button
                      key={i}
                      type="button"
                      tabIndex={-1}
                      title={on ? tr('Retirer de ce raccourci', 'Remove from this shortcut') : bar[i] ? tr('Remplacer ce raccourci', 'Replace this shortcut') : tr('Assigner à cette touche', 'Assign to this key')}
                      className={on ? 'on' : bar[i] ? 'used' : ''}
                      onClick={() => void window.api.setHotbar(i, on ? null : cur.id).then(refresh)}
                    >
                      {(i + 1) % 10}
                    </button>
                  )
                })}
              </div>
              <div className="bag2-hint">{tr("Touche 1 à 0 : met l'objet sur ce raccourci", 'Keys 1 to 0: put the item on that shortcut')}</div>
              <div className="bag2-hint border-t border-[rgb(var(--bc)/0.22)] pt-2.5 text-center">
                {tr('Entrée ou 2e clic : utiliser · G : donner à tenir', 'Enter or 2nd click: use · G: give to hold')}
              </div>
            </>
          )}
        </div>
      </div>
    </MenuFrame>
  )
}

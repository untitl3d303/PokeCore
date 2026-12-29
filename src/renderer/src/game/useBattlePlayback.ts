import { useEffect, useRef, useState } from 'react'
import type { BattleEvent, BattleMon, BattleView } from '@shared/battle'
import { audio, SE } from '../audio'
import { eventTimings, hpDrainMs } from '@shared/battleFx'
import { inUnys } from './unysTalk'
import { STATS_ANIM, STATUS_ANIM } from '@shared/battleAnims'

// Ce que l'écran montre pour un côté pendant que les événements du tour sont rejoués.
export interface ShownSide {
  mon: BattleMon | null // null : le monstre n'est pas encore entré
  hidden: boolean // K.O. : le sprite a disparu
  fx: string | null // nom de l'effet visuel en cours (voir BATTLE_FX)
  fxKey: number // change à chaque effet pour le relancer
  boxHidden?: boolean // le cadre de PV est retiré (le monstre est en train d'être rappelé)
  entry?: EntryCue // dernière entrée en combat de la place
}

// Une entrée en combat, pour l'image animée : `cry` part avec le mouvement, `done` évite de le rejouer.
export interface EntryCue {
  cry?: () => void
  done?: boolean
}

// Animations de changement de monstre jouées par l'écran de combat (null = pas d'animation, on enchaîne).
export interface SwitchHooks {
  recall: (side: 0 | 1, slot: 0 | 1) => Promise<void> | null // retour dans la balle du monstre affiché
  sendOut: (side: 0 | 1, reveal: () => void, slot: 0 | 1 | 2) => Promise<void> | null // lancer de balle ; reveal() quand elle s'ouvre
  levelStats?: (stats: NonNullable<BattleEvent['levelStats']>) => Promise<void> | null // tableau de montée de niveau
}

// Place à l'écran : 0 = joueur, 1 = adversaire, 2 et 3 = leurs seconds monstre en combat double.
export type Shown4 = ShownSide[] // 4 et 5 : troisième monstre des combats à trois de Blanc 2
export const posOf = (side: 0 | 1, slot: 0 | 1 | 2 = 0): 0 | 1 | 2 | 3 => (side + 2 * slot) as 0 | 1 | 2 | 3 // 4 et 5 à trois

// Animation de la ROM jouée sur un seul monstre (statut, changement de stats) : numéro dans la table des animations.
export interface ExtraAnim {
  id: number
  animArg?: number // changement de stats : type et stat (battleAnims.ts)
  status?: boolean // animation de statut : son du côté du monstre touché
  heal?: boolean // soin : animation à Sinnoh seulement
  mega?: boolean // Méga-Évolution : la scène 3D change de modèle avec la séquence de la ROM
  ds?: number // effet général Blanc 2 (DS_FX) : joué à la place en mode « Blanc 2 uniquement » ; id 0 = rien sur GBA
}

export interface MoveHook {
  (ev: BattleEvent, extra?: ExtraAnim): Promise<void> | null // renvoie une promesse si l'animation (attaque ou extra) est jouée à part
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export type ShownAbility = NonNullable<BattleEvent['ability']> & { key: number }

const fresh = (): ShownSide => ({ mon: null, hidden: false, fx: null, fxKey: 0 })

// Rejoue les événements d'un combat un par un, dans l'ordre du jeu :
// texte « X utilise Y ! » -> animation de l'attaque -> clignotement de la cible -> chute des PV -> messages.
export function useBattlePlayback(
  view: BattleView | null,
  playMove?: MoveHook,
  switchHooks?: SwitchHooks,
  gate = true // faux : les événements attendent (entrée des dresseurs et résumé d'équipe pas encore finis)
): { shown: Shown4; text: string | null; busy: boolean; ability: ShownAbility | null } {
  const [handled, setHandled] = useState(0)
  const [, setTick] = useState(0)
  const st = useRef<{ shown: Shown4; text: string | null; ability?: ShownAbility }>({ shown: [fresh(), fresh(), fresh(), fresh(), fresh(), fresh()], text: null })
  const running = useRef(false)
  const viewRef = useRef(view)
  viewRef.current = view
  const hookRef = useRef(playMove)
  hookRef.current = playMove
  const switchRef = useRef(switchHooks)
  switchRef.current = switchHooks
  const handledRef = useRef(0)

  const pending = view ? view.events.filter((e) => e.seq > handled) : []
  const busy = pending.length > 0

  useEffect(() => {
    if (running.current || !busy || !gate) return
    running.current = true
    const refresh = (): void => setTick((n) => n + 1)
    // `side` ici = place à l'écran (posOf) : 0 ou 1 en simple, jusqu'à 3 en double
    type Pos = 0 | 1 | 2 | 3
    const patch = (side: Pos, p: Partial<ShownSide>): void => {
      st.current.shown[side] = { ...st.current.shown[side], ...p }
      refresh()
    }
    const fx = (side: Pos, name: string): void => patch(side, { fx: name, fxKey: st.current.shown[side].fxKey + 1 })
    // Baisse (ou hausse) progressive de la barre de PV
    const drain = async (side: Pos, frac: number): Promise<void> => {
      const m = st.current.shown[side].mon
      if (!m) return
      const from = m.hp
      const to = Math.max(0, Math.min(m.maxHp, Math.round(frac * m.maxHp)))
      if (from === to) return
      // durée proportionnelle aux dégâts ; une image par rafraîchissement d'écran, freinage en fin de course
      // Unys : au pas de la console, 1 PV par image (ou 1 point de barre si moins de 48 PV), à vitesse égale
      const unys = inUnys()
      const ms = unys ? (Math.abs(to - from) * Math.min(1, 48 / m.maxHp) * 1000) / 60 : hpDrainMs(from / m.maxHp, to / m.maxHp)
      const t0 = performance.now()
      await new Promise<void>((done) => {
        const step = (): void => {
          const k = Math.min(1, (performance.now() - t0) / ms)
          const e = unys ? k : 1 - Math.pow(1 - k, 2) // ease-out
          const v = from + (to - from) * e
          const cur = st.current.shown[side].mon
          if (cur) patch(side, { mon: { ...cur, hp: Math.round(v), hpBar: k < 1 ? v : undefined } })
          if (k < 1) requestAnimationFrame(step)
          else done()
        }
        requestAnimationFrame(step)
      })
    }

    const play = async (ev: BattleEvent): Promise<void> => {
      const t = eventTimings(ev)
      if (ev.text) st.current.text = ev.text
      if (ev.ability) st.current.ability = { ...ev.ability, key: ev.seq } // Blanc 2 : fenêtre de talent
      // montée de niveau : fanfare de la ROM (MUS_LEVEL_UP, 257, appelée par le code du combat)
      if (ev.text && / monte au niveau \d+/.test(ev.text)) void audio.fanfare(SE.levelUp)
      const team = ev.side // 0 = joueur, 1 = adversaire
      const slot = ev.slot ?? 0
      const side = posOf(team, slot)
      // animation de statut de la ROM (avec son) : statut infligé, endormi, dégâts de poison...
      const general = ev.fx !== 'stat' && (ev.statusAnim || ev.dsFx)
      const statusPlayed = general ? hookRef.current?.(ev, { id: ev.statusAnim ? STATUS_ANIM[ev.statusAnim] : 0, status: true, ds: ev.dsFx }) ?? null : null
      if (statusPlayed) {
        refresh()
        await statusPlayed
      }
      // expérience : le monstre affiché prend son niveau, ses PV et sa barre d'expérience au fil des messages
      if (ev.fx === 'text' && ev.mon) {
        const cur = st.current.shown[side].mon
        if (cur) patch(side, { mon: { ...cur, ...ev.mon } })
      }
      if (ev.sub !== undefined) {
        const cur = st.current.shown[side].mon
        if (cur) patch(side, { mon: { ...cur, sub: ev.sub } })
        refresh()
      }
      switch (ev.fx) {
        case 'mega': {
          const p = hookRef.current?.(ev, { id: 0, mega: true }) ?? null
          if (p) {
            refresh()
            await p
          } else fx(side, 'status')
          const cur = st.current.shown[side].mon
          if (cur && ev.mon) patch(side, { mon: { ...cur, ...ev.mon } })
          if (ev.mon?.dexNum) void audio.playCry(ev.mon.dexNum, { pan: team === 0 ? -0.75 : 0.75 })
          await sleep(t.fxMs)
          break
        }
        case 'swap': {
          // combat triple : les deux monstres échangent leur place
          const to = posOf(team, ev.targetSlot ?? 1)
          const [a, b] = [st.current.shown[side], st.current.shown[to]]
          st.current.shown[side] = { ...b, fx: null }
          st.current.shown[to] = { ...a, fx: null }
          refresh()
          if (ev.text) await sleep(t.fxMs)
          break
        }
        case 'rotate':
          // combat rotatif : le devant puis les deux en retrait
          ev.trio?.forEach((mon, k) => patch(posOf(team, k as 0 | 1 | 2), { mon, hidden: !mon || mon.hp <= 0, boxHidden: false, fx: null }))
          if (ev.text) await sleep(450)
          break
        case 'enter': {
          const cur = st.current.shown[side]
          // cri du monstre (cri lu dans la ROM) : avec son mouvement d'entrée quand il en a un (l'image le lance alors),
          // sinon un peu après le début de l'entrée
          const dex = ev.mon?.dexNum
          const entry: EntryCue = {}
          if (dex) {
            entry.cry = () => void audio.playCry(dex)
            const animated = window.api.getBattleSprites(dex, Boolean(ev.mon?.shiny)).then((s) => Boolean(s.anim), () => false)
            setTimeout(() => void animated.then((a) => !a && entry.cry?.()), 650)
          }
          if (cur.mon === null) {
            // première entrée du combat : jouée par l'écran (Red lance sa balle)
            patch(side, { mon: ev.mon ?? null, hidden: false, entry })
            fx(side, team === 1 ? 'enter-foe' : 'enter-player')
            break
          }
          // changement de monstre : rappel (sauf si l'ancien est K.O.), puis lancer de balle
          const sw = switchRef.current
          if (!cur.hidden && sw) {
            patch(side, { boxHidden: true })
            const r = sw.recall(team, slot as 0 | 1)
            if (r) {
              st.current.text = ev.recallText ?? (team === 0 ? `${cur.mon.name}, reviens !` : `L'adversaire retire ${cur.mon.name} !`)
              refresh()
              await r
              patch(side, { hidden: true, fx: null }) // rentré dans la Ball : il ne réapparaît pas pendant la pause
              await sleep(350)
              st.current.text = ev.text ?? null
            }
            patch(side, { hidden: true, fx: null })
          }
          patch(side, { mon: ev.mon ?? null, hidden: true, boxHidden: false, entry })
          let revealed = false
          const reveal = (): void => {
            if (revealed) return
            revealed = true
            patch(side, { hidden: false })
            fx(side, 'enter-ball')
          }
          const s = sw?.sendOut(team, reveal, slot as 0 | 1 | 2) ?? null
          if (s) await s
          reveal()
          break
        }
        case 'move': {
          refresh()
          await sleep(t.beforeMs) // le texte « X utilise Y ! » reste lisible avant l'animation
          const custom = ev.failed && !ev.charge ? null : (hookRef.current?.(ev) ?? null)
          if (custom) await custom
          else if (ev.failed) await sleep(t.fxMs) // attaque ratée / sans effet : pas d'animation, comme dans le jeu
          else {
            fx(side, team === 0 ? 'lunge-player' : 'lunge-foe')
            await sleep(t.fxMs)
          }
          break
        }
        case 'hit':
          if (statusPlayed) {
            // dégâts de fin de tour (poison, brûlure...) : pas de son de coup ni de clignotement, comme le jeu
            await drain(side, ev.frac ?? 0)
            break
          }
          audio.se(ev.eff === 1 ? 'superEffective' : ev.eff === -1 ? 'notEffective' : 'effective')
          fx(side, 'hit') // la cible clignote, puis la barre de PV descend
          await sleep(t.fxMs)
          await drain(side, ev.frac ?? 0)
          break
        case 'heal':
          if (!statusPlayed) await hookRef.current?.(ev, { id: 0, heal: true })
          await drain(side, ev.frac ?? 1)
          break
        case 'hp':
          // PV fixés d'un coup (Balance) : la barre glisse, sans coup ni soin
          await drain(side, ev.frac ?? 0)
          break
        case 'faint':
          refresh()
          await drain(side, 0) // K.O. sans dégâts affichés (Explosion, Souvenir, Requiem...) : la barre se vide avant la chute
          audio.se('faint')
          // cri de K.O. (mode 5 de la ROM : plus grave, relâché)
          if (st.current.shown[side].mon?.dexNum) void audio.playCry(st.current.shown[side].mon!.dexNum, { mode: 5, pan: team === 0 ? -0.75 : 0.75 })
          fx(side, 'faint')
          await sleep(t.fxMs)
          patch(side, { hidden: true, fx: null })
          break
        case 'status': {
          const m = st.current.shown[side].mon
          // status absent = guérison (réveil, dégel...) : l'icône disparaît, sans effet visuel
          if (m) patch(side, { mon: { ...m, status: ev.status } })
          if (!statusPlayed && ev.status) fx(side, 'status')
          break
        }
        case 'stat': {
          // animation « changement de stats » de la ROM (son 232 hausse / 238 baisse) ; sinon effet simple
          const p = ev.animArg !== undefined ? hookRef.current?.(ev, { id: STATS_ANIM, animArg: ev.animArg, ds: ev.dsFx }) ?? null : null
          if (p) {
            refresh()
            await p
          } else if (ev.animArg !== undefined) fx(side, ev.up ? 'stat-up' : 'stat-down')
          break
        }
        default:
          refresh()
          break
      }
      await sleep(t.waitMs)
      if (ev.levelStats) await switchRef.current?.levelStats?.(ev.levelStats)
    }

    void (async () => {
      for (;;) {
        const v = viewRef.current
        const next = v?.events.find((e) => e.seq > handledRef.current)
        if (!next) break
        // au début du combat, comme dans le jeu : « Un X sauvage apparaît ! » puis « Go ! X ! » (adversaires d'abord, en double aussi)
        let order = [next]
        if (next.fx === 'enter' && st.current.shown.every((s) => s.mon === null)) {
          const run: BattleEvent[] = []
          for (let s = next.seq; ; s++) {
            const e = v?.events.find((x) => x.seq === s)
            if (!e || e.fx !== 'enter') break
            run.push(e)
          }
          order = [...run.filter((e) => e.side === 1), ...run.filter((e) => e.side === 0)]
        }
        for (const ev of order) {
          try {
            await play(ev)
          } catch {
            // un effet raté ne doit jamais bloquer le combat
          }
        }
        handledRef.current = Math.max(...order.map((e) => e.seq))
        setHandled(handledRef.current)
      }
      st.current.text = null
      running.current = false
      refresh()
    })()
  }, [busy, gate])

  return { shown: st.current.shown, text: st.current.text, busy, ability: st.current.ability ?? null }
}

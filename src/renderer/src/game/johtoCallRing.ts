// Appels reçus à Johto : de temps en temps l'appareil sonne ; on décroche en l'ouvrant, sinon la sonnerie s'arrête.
// Rien ne s'ouvre tout seul et rien n'arrête le joueur. Chacun a ses appels.
import { useEffect, useRef, useState } from 'react'
import type { CallContext } from '@shared/johtoCall'
import { playScriptSound } from './scriptSounds'

const PERIOD = 10 * 60_000 // une chance toutes les dix minutes de jeu (supposé)
const CHANCE = 0.5
const RINGING = 30_000 // puis l'appel est manqué (supposé)
const RING_SE = 2169 // sonnerie du téléphone dans la ROM (supposé)
const MEMORY = 5 // les derniers à avoir appelé attendent leur tour

export function useCallRing(active: boolean, idle: () => boolean, context: () => CallContext | null): { ringing: number | null; stop: () => void } {
  const [ringing, setRinging] = useState<number | null>(null)
  const state = useRef({ played: 0, until: 0, skip: [] as number[] })
  const live = useRef({ idle, context, ringing })
  live.current = { idle, context, ringing }

  useEffect(() => {
    if (!active) return
    const s = state.current
    const id = window.setInterval(() => {
      const { idle: free, context: ctx, ringing: on } = live.current
      if (on !== null) {
        if (Date.now() > s.until) setRinging(null)
        else if (free()) playScriptSound('se', RING_SE)
        return
      }
      if (!free()) return // script, combat ou menu : le temps ne compte pas
      s.played += 1000
      if (s.played < PERIOD) return
      s.played = 0
      const at = ctx()
      if (!at || Math.random() >= CHANCE) return
      void window.api
        .johtoCallRing(at, s.skip)
        .then((caller) => {
          if (caller === null) return
          s.skip = [...s.skip, caller].slice(-MEMORY)
          s.until = Date.now() + RINGING
          setRinging(caller)
        })
        .catch(() => {})
    }, 1000)
    return () => window.clearInterval(id)
  }, [active])

  return { ringing: active ? ringing : null, stop: () => setRinging(null) }
}

// Tournoi de l'Arène, chez l'hôte : tableau (shared/arena/bracket), lancement des matchs, résultats envoyés à la salle.
// 1er tour d'un tournoi à 8 : tous les matchs en même temps. Demi-finales et finale : un match à la fois, les autres regardent.
import { cupOver, isSeparate, makeCup, matchAt, nextMatches, recordGame, setLive, walkover, type ArenaCup, type MatchRef } from '@shared/arena/bracket'
import type { ArenaState } from '@shared/arena/room'
import { arenaSend, getArena } from './arenaService'
import { onArenaDetach, startMatch, type MatchOutcome } from './arenaBattle'

const NEXT_MS = 6000 // pause entre deux combats : le temps de lire le résultat
let cup: ArenaCup | null = null
let timer: ReturnType<typeof setTimeout> | null = null

onArenaDetach(() => stopCup())

export function stopCup(): void {
  cup = null
  if (timer) clearTimeout(timer)
  timer = null
}

function publish(): void {
  if (cup) arenaSend({ type: 'cup', cup })
}

// Bouton « Lancer » de l'hôte en tournoi : places 0 contre 1, 2 contre 3... (places vides = exempts).
export function hostStartCup(state: ArenaState): void {
  if (cup && !cupOver(cup)) return
  stopCup()
  const size = state.rules.format === 'cup8' ? 8 : 4
  const seats = Array.from({ length: size }, (_, i) => state.players.find((p) => p.seat === i)?.id ?? null)
  cup = makeCup(seats, size, state.rules.bestOf)
  publish()
  pump()
}

const inRoom = (id: string | null): boolean => !!id && !!getArena().state?.players.some((p) => p.id === id)

// Lance les matchs prêts ; un joueur parti de la salle perd par forfait.
export function pump(): void {
  timer = null
  const rules = getArena().state?.rules
  if (!cup || !rules) return
  for (let guard = 0; guard < 16 && cup && !cupOver(cup); guard++) {
    const refs = nextMatches(cup)
    if (refs.length === 0) break
    let changed = false
    for (const ref of refs) {
      const m = matchAt(cup, ref)
      if (!m?.a || !m.b) continue
      if (!inRoom(m.a) || !inRoom(m.b)) {
        cup = walkover(cup, ref, inRoom(m.a) ? 1 : 0)
        changed = true
        continue
      }
      const id = startMatch([m.a, m.b], rules, { watch: isSeparate(cup, ref[0]), room: false, onDone: (o) => done(ref, o) })
      if (id) cup = setLive(cup, ref, id)
    }
    if (!changed) break // sinon un forfait a peut-être libéré le match suivant
  }
  publish()
}

function done(ref: MatchRef, o: MatchOutcome): void {
  if (!cup) return
  if (o && 'draw' in o) cup = setLive(cup, ref, null) // match nul : rien de compté, pump le relance
  else if (o && 'team' in o) cup = recordGame(cup, ref, o.team)
  else if (o) cup = walkover(cup, ref, o.loser === 0 ? 0 : 1)
  else cup = walkover(cup, ref, 1) // annulé sans coupable : le joueur du haut passe (le tournoi avance toujours)
  publish()
  if (!cupOver(cup)) timer = setTimeout(pump, NEXT_MS)
}

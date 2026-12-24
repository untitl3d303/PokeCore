// Concours (Émeraude) : les specials du Hall qui lisent l'état du concours en cours, l'équipe et les gagnants gardés.
// Pur : l'environnement (équipe, gagnants, tirage des adversaires) est donné par l'appelant (main/contestSpecials en jeu, tests sur les ROM).
import {
  CAPTIONS_PER_CATEGORY, CH, ENTRY_RESULT, MUSEUM_FIRST, NUM_WINNERS, PLAYER_INDEX, artistReady, entryEligibility, museumSlot, pushHallWinner, winnerIndex, withNewRibbon,
  type ContestSession, type ContestWinnerSave
} from './contestHall'
import type { SpecialResult } from './daycare'

export const VAR_RESULT_ID = 0x800d

export interface FlowMon {
  egg: boolean
  hp: number
  shiny: boolean
  ribbons?: number[] // rubans de concours (5 catégories)
  artist?: boolean
}

export interface FlowEnv {
  party: FlowMon[]
  winners: (ContestWinnerSave | null)[] // 13 places, modifié ici
  makeSession: (slot: number, category: number, rank: number) => ContestSession | null // tirage des adversaires (SetContestants)
  random: () => number
  dirty: boolean // vrai si l'équipe ou les gagnants ont changé : l'appelant sauvegarde
}

export interface FlowState {
  session: ContestSession | null
  caption: number // légende tirée pour l'artiste / le Musée (catégorie x 3 + variante)
}

export interface FlowVars {
  v8004: number
  v8005: number
  v8006: number
  rank: number
  category: number
}

const ok = (result: number, vars?: Record<number, number>, str?: Record<number, string>): SpecialResult => ({ result, vars, str })

const saveOf = (s: ContestSession, who: number, kind: 'hall' | 'museum', caption: number): ContestWinnerSave => ({
  species: s.names[who].species, form: s.names[who].form, nickname: s.names[who].nickname, trainer: s.names[who].trainer, rank: s.rank, shiny: s.names[who].shiny,
  category: kind === 'hall' ? s.category : caption
})

// Début de l'écran des résultats (Task_ShowContestResults) : le gagnant est gardé pour le tableau du Hall, la légende de l'artiste est tirée
export function beginResults(st: FlowState, env: FlowEnv): ContestSession | null {
  const s = st.session
  if (!s?.outcome) return null
  env.winners = pushHallWinner(env.winners, saveOf(s, winnerIndex(s.outcome.placing), 'hall', 0))
  st.caption = s.category * CAPTIONS_PER_CATEGORY + Math.floor(env.random() * CAPTIONS_PER_CATEGORY)
  env.dirty = true
  return s
}

// Tableau du Hall (1-8), du Musée (9-13) ou de l'artiste (0) tel qu'on l'affiche ; null = place vide
export function paintingAt(n: number, st: FlowState, env: FlowEnv, defaults: ContestWinnerSave[]): { w: ContestWinnerSave; kind: 'artist' | 'hall' | 'museum' } | null {
  const s = st.session
  if (n === 0) return s?.outcome ? { w: saveOf(s, winnerIndex(s.outcome.placing), 'museum', st.caption), kind: 'artist' } : null
  const w = env.winners[n - 1] ?? (n < MUSEUM_FIRST ? defaults[n - 1] ?? null : null)
  return w ? { w, kind: n < MUSEUM_FIRST ? 'hall' : 'museum' } : null
}

export function flowSpecial(id: number, v: FlowVars, st: FlowState, env: FlowEnv): SpecialResult | null {
  const s = st.session
  const who = Math.max(0, Math.min(3, v.v8006))
  const mon = env.party[s?.slot ?? v.v8004]
  switch (id) {
    case CH.tryEnter: {
      const m = env.party[v.v8004]
      if (!m) return ok(ENTRY_RESULT.cant, { [VAR_RESULT_ID]: ENTRY_RESULT.cant })
      const r = entryEligibility(m.ribbons?.[v.category] ?? 0, v.rank, m.egg, m.hp)
      if (r !== ENTRY_RESULT.cant) st.session = env.makeSession(v.v8004, v.category, v.rank)
      return ok(r, { [VAR_RESULT_ID]: r })
    }
    case CH.hasWon: {
      const r = (mon?.ribbons?.[v.category] ?? 0) > v.rank ? 1 : 0
      return ok(r, { [VAR_RESULT_ID]: r })
    }
    case CH.giveRibbon: {
      if (!s?.outcome || s.outcome.place !== 0 || !mon) return ok(0)
      const next = withNewRibbon(mon.ribbons, s.category, s.rank)
      if (next) {
        mon.ribbons = next
        env.dirty = true
      }
      return ok(0)
    }
    case CH.artistRibbon: {
      if (!s?.outcome || !artistReady(s.outcome) || !mon || mon.artist) return ok(0, { [VAR_RESULT_ID]: 0 })
      mon.artist = true
      env.dirty = true
      return ok(1, { [VAR_RESULT_ID]: 1 })
    }
    case CH.readyArtist: {
      const r = s?.outcome && artistReady(s.outcome) ? 1 : 0
      return ok(r, { 0x8004: r })
    }
    case CH.winnerId: {
      const w = winnerIndex(s?.outcome?.placing)
      return ok(w, { 0x8005: w })
    }
    case CH.playerId:
      return ok(PLAYER_INDEX, { 0x8004: PLAYER_INDEX })
    case CH.winnerTrainer:
      return ok(0, undefined, { 2: s?.names[winnerIndex(s.outcome?.placing)]?.trainer ?? '' })
    case CH.winnerMon:
      return ok(0, undefined, { 0: s?.names[winnerIndex(s.outcome?.placing)]?.nickname ?? '' })
    case CH.trainerAndMon:
      return ok(0, { 0x8004: s?.names[who]?.species ?? 0 }, { 0: s?.names[who]?.trainer ?? '', 2: s?.names[who]?.nickname ?? '' })
    case CH.trainerGfx:
      return ok(0, { 0x4010: s?.names[0]?.gfx ?? 0, 0x4011: s?.names[1]?.gfx ?? 0, 0x4012: s?.names[2]?.gfx ?? 0 })
    case CH.condition: {
      const r = s?.round1[who] ?? 0
      return ok(r, { 0x8004: r })
    }
    case CH.saveMuseum: {
      // seul le monstre du joueur entre au Musée (une place par catégorie)
      if (s?.outcome && winnerIndex(s.outcome.placing) === PLAYER_INDEX) {
        const list = [...env.winners]
        while (list.length < NUM_WINNERS) list.push(null)
        list[museumSlot(s.category) - 1] = saveOf(s, PLAYER_INDEX, 'museum', st.caption)
        env.winners = list
        env.dirty = true
      }
      return ok(0)
    }
    case CH.countMuseum: {
      const n = env.winners.slice(MUSEUM_FIRST - 1, NUM_WINNERS).filter((w) => w).length
      return ok(n, { 0x8004: n })
    }
    case CH.showPainting: {
      // données du tableau n (v8004) pour l'écran : espèce, noms, catégorie, rang
      const p = paintingAt(v.v8004, st, env, [])
      return p ? ok(1, { 0x8004: p.w.species, 0x8005: p.w.category, 0x8006: p.w.rank }, { 0: p.w.nickname, 1: p.w.trainer }) : ok(0)
    }
    default:
      return null
  }
}

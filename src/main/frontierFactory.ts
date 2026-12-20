// Usine de combat de la Zone de Combat : fonctions CallBattleFactoryFunction (VAR_0x8004 = sous-fonction, VAR_0x8005 / 0x8006 = données).
// Les monstres loués vivent dans save.tent (offre, équipe louée, équipe du dernier dresseur battu) et ne touchent jamais l'équipe du joueur ;
// l'écran de location / d'échange est celui de la Tente de Poivressel (TentScreen). Les combats sont dans frontierHallBattle.ts.
import { VAR_OBJ_GFX_ID_0 } from '@shared/battleTent'
import {
  FACTORY_DATA_ACTIVE, FACTORY_DATA_STREAK, FACTORY_DATA_SWAPS, FACTORY_GENERATE_OPPONENT, FACTORY_GENERATE_RENTALS, FACTORY_GET, FACTORY_INIT, FACTORY_OPPONENT_STYLE,
  FACTORY_OPPONENT_TYPE, FACTORY_SAVE, FACTORY_SET, FACTORY_SET_OPPONENT_GFX, FACTORY_SET_OPPONENT_MONS, FACTORY_SET_SWAPPED, GAME_TYPES, NUM_TYPES, battleStyle,
  generateFactoryOpponent, generateFactoryRentals, mostCommonType
} from '@shared/frontierFactory'
import { hallActive, hallRents, setHallRents } from '@shared/frontierHalls'
import { gameDex } from './gameData'
import { VAR_RESULT, hallGet, hallInit, hallSet, type HallCtx } from './frontierHall'
import { speciesId } from './trainerBattle'

// Types du jeu des 3 monstres du prochain adversaire (le 2e type vaut le 1er pour un monstre d'un seul type)
function foeTypes(c: HallCtx): [number, number][] {
  const out: [number, number][] = []
  for (const r of c.s.foes) {
    const sid = c.f ? speciesId(c.f.mons[r.id]?.species ?? 0) : null
    if (!sid) continue
    const names = gameDex.species.get(sid).types
    const a = Math.max(0, GAME_TYPES.indexOf(names[0]))
    out.push([a, names[1] ? Math.max(0, GAME_TYPES.indexOf(names[1])) : a])
  }
  return out
}

export async function factoryCall(c: HallCtx): Promise<boolean> {
  const { s, st, f, h, lvl, streak } = c
  const t = f?.factory
  switch (c.v[0]) {
    case FACTORY_INIT: // InitFactoryChallenge : défi remis à zéro ; une série qui n'était plus en cours repart de zéro (locations aussi)
      hallInit(c)
      Object.assign(s, { offer: [], team: [] })
      st.swapped = false
      if (!hallActive(st, h, st.mode, lvl)) setHallRents(st, h, st.mode, lvl, 0)
      return true
    case FACTORY_GET:
      if (c.v[1] === FACTORY_DATA_SWAPS) c.set(VAR_RESULT, hallRents(st, h, st.mode, lvl))
      else hallGet(c) // FACTORY_DATA_STREAK, FACTORY_DATA_ACTIVE : numéros 1 et 2, comme le Palais
      return true
    case FACTORY_SET:
      if (c.v[1] === FACTORY_DATA_SWAPS) {
        if (st.swapped) setHallRents(st, h, st.mode, lvl, c.v[2]) // compté seulement après une location ou un échange
        st.swapped = false
      } else if (c.v[1] === FACTORY_DATA_STREAK || c.v[1] === FACTORY_DATA_ACTIVE) hallSet(c)
      return true
    case FACTORY_SAVE: Object.assign(c.out, await c.save()); return true
    case FACTORY_SET_SWAPPED: st.swapped = true; return true
    case FACTORY_SET_OPPONENT_MONS: s.lastFoes = s.foes; return true // SetRentalsToOpponentParty : l'équipe battue sert à l'échange
    case FACTORY_SET_OPPONENT_GFX: // SetOpponentGfxVar : image du personnage du dresseur adverse
      if (c.f && c.d) c.set(VAR_OBJ_GFX_ID_0, c.d.objGfx[c.f.trainers[s.opponent]?.cls] ?? 0)
      return true
    case FACTORY_GENERATE_OPPONENT:
      if (f && t) generateFactoryOpponent(f, t, s, lvl, streak, Math.random)
      st.brain = false
      return true
    case FACTORY_GENERATE_RENTALS:
      if (f && t) s.offer = generateFactoryRentals(f, t, lvl, streak, hallRents(st, h, st.mode, lvl), Math.random)
      s.team = []
      s.lastFoes = []
      return true
    case FACTORY_OPPONENT_TYPE: c.set(VAR_RESULT, s.foes.length ? mostCommonType(foeTypes(c)) : NUM_TYPES); return true
    case FACTORY_OPPONENT_STYLE:
      c.set(VAR_RESULT, f && t ? battleStyle(t, s.foes.map((r) => f.mons[r.id]?.moves ?? [])) : 0)
      return true
  }
  return true // 4 et 5 (vides dans le jeu), 6 et 7 (écrans : tentHost), 10 (équipes refaites à chaque combat), 16 (objets tenus remis) : sans effet
}

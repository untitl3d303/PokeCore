// Fosse de Combat de la Zone de Combat : fonctions CallBattlePikeFunction (VAR_0x8004 = sous-fonction, VAR_0x8005 / 0x8006 = données ; pour
// le tirage de salle et les soins avant la Reine, VAR_0x8007 = porte choisie, rangée par l'hôte dans le 3e nombre).
// Les 3 monstres du défi sont des COPIES (save.tent.run, frontierRun.ts) : PV, PP et statut restent d'une salle à l'autre ; la vraie équipe ne change jamais.
import { speechText, VAR_OBJ_GFX_ID_0 } from '@shared/battleTent'
import { MAX_STREAK, brainSymbol, pickTrainerMons, scaledTrainerId, type FrontierData } from '@shared/frontier'
import { hallActive, hallStreak, setHallActive, setHallStreak } from '@shared/frontierHalls'
import { isHealthy } from '@shared/frontierRun'
import {
  GFX_DUSCLOPS, GFX_GENTLEMAN, GFX_KIRLIA, GFX_RECEPTIONIST, NUM_PIKE_ROOMS, PD, PIKE_MAPS, PIKE_STATUS_IDS, PK, ROOM_BRAIN, ROOM_DOUBLE, ROOM_HARD, ROOM_HEAL_PART, ROOM_NPC,
  ROOM_SINGLE, ROOM_STATUS, STATUSMON_DUSCLOPS, VAR_OBJ_GFX_ID_1, inflictStatus, newPike, nextRoomType, pickHint, queenType, type PikeMon, type PikeState
} from '@shared/frontierPike'
import type { ChallengeRun } from '@shared/frontierRun'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import { VAR_RESULT, hallInit, type HallCtx } from './frontierHall'
import { healSome, isFullyHealed, startRun } from './frontierRun'

const rng = Math.random
export const pikeOf = (c: Pick<HallCtx, 'st'>): PikeState => (c.st.pike ??= newPike())

// Types et talent d'un monstre de la réserve
export function pikeMon(m: ChallengeRun['mons'][number]): PikeMon {
  const sp = gameDex.species.get(m.species)
  return { alive: m.currentHp > 0, healthy: isHealthy(m), types: sp.exists ? [...sp.types] : [], ability: gameDex.abilities.get(m.ability).id }
}
const twoAlive = (run: ChallengeRun): boolean => run.mons.filter((m) => m.currentHp === 0).length < 2 // AtLeastTwoAliveMons
const someHealthy = (run: ChallengeRun): boolean => run.mons.some(isHealthy) // AtLeastOneHealthyMon (au moins un monstre sain)

// Dresseur tiré pour une salle : tranche de la série (14 salles par défi), jamais un dresseur déjà rencontré dans ce défi
function pickTrainer(f: FrontierData, c: HallCtx, battleNum: number, skip: number): number {
  const challengeNum = Math.floor(c.streak / NUM_PIKE_ROOMS)
  const seen = c.s.trainerIds.slice(0, Math.max(0, c.s.battleNum - skip))
  let id = 0
  for (let guard = 0; guard < 10000; guard++) {
    id = scaledTrainerId(f, challengeNum, battleNum, rng)
    if (!seen.includes(id)) break
  }
  return id
}
const trainerGfx = (c: HallCtx, id: number): number => c.d?.objGfx[c.f?.trainers[id]?.cls ?? -1] ?? 0

// PrepareOneTrainer(difficult) : combat simple (dresseur de la 2e tranche) ou difficile (tranche du dernier combat)
function prepareOne(c: HallCtx, f: FrontierData, hard: boolean): void {
  const { s } = c
  const id = pickTrainer(f, c, hard ? 6 : 1, 1)
  s.opponent = id
  s.foes = pickTrainerMons(f, id, c.lvl, 3, rng)
  if (s.battleNum < NUM_PIKE_ROOMS && s.battleNum >= 1) s.trainerIds[s.battleNum - 1] = id
  c.set(VAR_OBJ_GFX_ID_0, trainerGfx(c, id))
}
// PrepareTwoTrainers : deux dresseurs, un monstre chacun
function prepareTwo(c: HallCtx, f: FrontierData): void {
  const { s } = c
  const pk = pikeOf(c)
  const a = pickTrainer(f, c, 1, 1)
  if (s.battleNum >= 1 && s.battleNum <= NUM_PIKE_ROOMS) s.trainerIds[s.battleNum - 1] = a
  let b = 0
  for (let guard = 0; guard < 10000; guard++) {
    b = scaledTrainerId(f, Math.floor(c.streak / NUM_PIKE_ROOMS), 1, rng)
    if (!s.trainerIds.slice(0, s.battleNum).includes(b)) break
  }
  if (s.battleNum >= 2 && s.battleNum < NUM_PIKE_ROOMS) s.trainerIds[s.battleNum - 2] = b
  s.opponent = a
  pk.foeB = b
  s.foes = [...pickTrainerMons(f, a, c.lvl, 1, rng), ...pickTrainerMons(f, b, c.lvl, 1, rng)]
  c.set(VAR_OBJ_GFX_ID_0, trainerGfx(c, a))
  c.set(VAR_OBJ_GFX_ID_1, trainerGfx(c, b))
}

// Statut de la salle : posé sur les copies (jamais sur la vraie équipe)
function applyStatus(c: HallCtx): void {
  const run = c.s.run
  const pk = pikeOf(c)
  if (!run) return
  const r = inflictStatus(run.mons.map(pikeMon), c.s.battleNum, rng)
  if (!r) return
  pk.status = r.status
  pk.statusMon = r.mon
  for (const i of r.hit) run.mons[i].status = PIKE_STATUS_IDS[r.status]
}

// SetupRoomObjectEvents : images des deux personnages de la salle (VAR_OBJ_GFX_ID_0 / 1) et préparation de l'adversaire
function setupObjects(c: HallCtx): void {
  const { f, st } = c
  const pk = pikeOf(c)
  c.set(VAR_OBJ_GFX_ID_0, GFX_RECEPTIONIST)
  c.set(VAR_OBJ_GFX_ID_1, GFX_DUSCLOPS)
  if (pk.roomType !== ROOM_BRAIN) st.brain = false
  switch (pk.roomType) {
    case ROOM_SINGLE: if (f) prepareOne(c, f, false); break
    case ROOM_NPC:
      pk.npc = Math.floor(rng() * (f?.pike?.npcs.length ?? 1))
      c.set(VAR_OBJ_GFX_ID_0, f?.pike?.npcs[pk.npc]?.gfx ?? GFX_RECEPTIONIST)
      break
    case ROOM_STATUS:
      c.set(VAR_OBJ_GFX_ID_0, GFX_GENTLEMAN)
      c.set(VAR_OBJ_GFX_ID_1, pk.statusMon === STATUSMON_DUSCLOPS ? GFX_DUSCLOPS : GFX_KIRLIA)
      break
    case ROOM_HEAL_PART: c.set(VAR_OBJ_GFX_ID_0, GFX_GENTLEMAN); break
    case ROOM_HARD:
      if (f) prepareOne(c, f, true)
      c.set(VAR_OBJ_GFX_ID_1, GFX_RECEPTIONIST)
      break
    case ROOM_DOUBLE: if (f) prepareTwo(c, f); break
    case ROOM_BRAIN:
      // SetFrontierBrainObjEventGfx : la Reine est l'adversaire, équipe d'argent ou d'or selon ses symboles
      st.brain = true
      st.brainSymbol = f ? brainSymbol(f, c.h.facility, c.streak, c.symbols) : 0
      c.set(VAR_OBJ_GFX_ID_0, f?.brainGfxAll?.[c.h.facility] ?? f?.brainGfx ?? GFX_RECEPTIONIST)
      c.set(VAR_OBJ_GFX_ID_1, GFX_RECEPTIONIST)
      break
  }
}

async function npcMessage(c: HallCtx): Promise<void> {
  const pk = pikeOf(c)
  const npc = c.f?.pike?.npcs[pk.npc]
  const n = c.s.battleNum
  const id = npc ? (n <= 4 ? npc.speech[0] : n <= 10 ? npc.speech[1] : npc.speech[2]) : 0
  const names = await loadGameNames()
  const words = c.f?.pike?.speeches[id]
  c.out.str = { 3: words ? speechText(words, (m) => names?.moves[m] ?? '', (m) => names?.species[m] ?? '') : '' }
}

async function trainerIntro(c: HallCtx): Promise<void> {
  const pk = pikeOf(c)
  const tr = c.f?.trainers[c.v[1] === 1 ? pk.foeB : c.s.opponent]
  const names = await loadGameNames()
  c.out.str = { 3: tr ? speechText(tr.before, (m) => names?.moves[m] ?? '', (m) => names?.species[m] ?? '') : '' }
}

export async function pikeCall(c: HallCtx): Promise<boolean> {
  const { s, f, st, h, lvl, streak, v, set } = c
  const pk = pikeOf(c)
  const run = s.run
  const t = f?.pike
  switch (v[0]) {
    case PK.INIT: // InitPikeChallenge : défi remis à zéro, copies des 3 monstres choisis (PV pleins)
      hallInit(c)
      pk.wild = false
      startRun(s, lvl)
      return true
    case PK.SET_ROOM_TYPE: { // v[2] = porte choisie (VAR_0x8007)
      const d = f?.pike
      if (!d || !run) return true
      pk.roomType = nextRoomType({ hints: d.hints, hintType: pk.hintType, hintIndex: pk.hintIndex, healOff: pk.healOff, twoAlive: twoAlive(run), someHealthy: someHealthy(run) }, v[2], rng)
      if (pk.roomType === ROOM_STATUS) applyStatus(c)
      return true
    }
    case PK.GET_DATA:
      set(VAR_RESULT, v[1] === PD.PRIZE ? st.prize : v[1] === PD.STREAK ? streak : v[1] === PD.RECORD ? pk.record[lvl] : v[1] === PD.TOTAL ? pk.total[lvl] : hallActive(st, h, 0, lvl) ? 1 : 0)
      return true
    case PK.SET_DATA:
      if (v[1] === PD.PRIZE) st.prize = v[2]
      else if (v[1] === PD.ACTIVE) setHallActive(st, h, 0, lvl, v[2] !== 0)
      else if (v[2] <= MAX_STREAK) {
        if (v[1] === PD.STREAK) setHallStreak(st, h, 0, lvl, v[2])
        else if (v[1] === PD.RECORD) pk.record[lvl] = Math.max(pk.record[lvl], v[2])
        else if (v[1] === PD.TOTAL) pk.total[lvl] = v[2]
      }
      return true
    case PK.IS_FINAL: set(VAR_RESULT, s.battleNum > NUM_PIKE_ROOMS ? 1 : 0); return true
    case PK.SET_OBJECTS: setupObjects(c); return true
    case PK.GET_ROOM_TYPE: set(VAR_RESULT, pk.roomType); return true
    case PK.IN_WILD_ROOM: pk.wild = true; return true
    case PK.OUT_WILD_ROOM: pk.wild = false; return true
    case PK.SAVE: Object.assign(c.out, await c.save()); return true
    case PK.GET_STATUS: set(VAR_RESULT, pk.status); return true
    case PK.GET_STATUS_MON: set(VAR_RESULT, pk.statusMon); return true
    case PK.HEAL_ONE_TWO: {
      const n = Math.floor(rng() * 2) + 1
      if (run) healSome(run, n, rng)
      set(VAR_RESULT, n)
      return true
    }
    case PK.NPC_MESSAGE: await npcMessage(c); return true
    case PK.IS_IN: set(VAR_RESULT, c.here && c.here.group === 26 && [PIKE_MAPS.threePath, PIKE_MAPS.room, PIKE_MAPS.wild].includes(c.here.index) ? 1 : 0); return true
    case PK.SET_HINT: {
      const queenNext = !!f && queenType(f.streaks[h.facility], streak, 1, c.symbols) !== 0
      const r = pickHint(queenNext, { healOff: pk.healOff, twoAlive: run ? twoAlive(run) : true, someHealthy: run ? someHealthy(run) : true }, rng)
      pk.hintIndex = r.index
      pk.hintType = r.type
      set(VAR_RESULT, r.queen ? 1 : 0)
      return true
    }
    case PK.GET_HINT_ID: set(VAR_RESULT, pk.hintIndex); return true
    case PK.GET_HINT: set(VAR_RESULT, t?.hints[pk.hintType] ?? 0); return true
    case PK.CLEAR_TRAINERS: s.trainerIds = []; return true
    case PK.TRAINER_INTRO: await trainerIntro(c); return true
    case PK.QUEEN_TYPE: set(VAR_RESULT, f ? queenType(f.streaks[h.facility], streak, 0, c.symbols) : 0); return true
    case PK.HEAL_BEFORE_QUEEN: {
      const n = t?.healBefore[pk.hintIndex]?.[v[2]] ?? 0
      if (run) healSome(run, n, rng)
      set(VAR_RESULT, n)
      return true
    }
    case PK.HEAL_ROOMS_OFF: pk.healOff = v[1] !== 0; return true
    case PK.IS_FULL_HEALTH: set(VAR_RESULT, !run || isFullyHealed(run) ? 1 : 0); return true
    case PK.RESET_ITEMS: s.run = undefined; return true // fin du défi (victoire, défaite, abandon) : les copies disparaissent, la vraie équipe n'a jamais bougé
  }
  return true // 9, 10 (vides), 15 (éclair : hôte), 26 (objets tenus gardés : les copies gardent les leurs) : VAR_RESULT intact, comme le jeu
}

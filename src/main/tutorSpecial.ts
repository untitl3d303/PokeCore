// Donneurs de capacités (special ChooseMonForMoveTutor, 397 ; Émeraude 477) : VAR_0x8005 = indice dans la table des
// attaques de la ROM (tutors.json). Monstres aptes : sources « 3T » de Showdown, comme les CT (« 3M »).
import { tr } from '@shared/lang/tr'
import type { TutorView } from '@shared/moveLearn'
import { ULTIMATE, ultimateByTutor } from '@shared/seviiSide'
import type { StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { gameDex, learnsBy } from './gameData'
import { msg } from './gameLang'
import { loadGameNames, speciesName } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { loadTutors } from './tmStore'

// Attaques ultimes du Cap Falaise (Rouge Feu) : numéros après la table de la ROM.
async function tutorMove(index: number): Promise<string | null> {
  const table = await loadTutors()
  const num = table?.[index] ?? (table ? ultimateByTutor(index)?.move : undefined)
  return num ? (gameDex.moves.all().find((m) => m.num === num)?.id ?? null) : null
}

function moveLabel(id: string, names: GameNames | null): string {
  const m = gameDex.moves.get(id)
  return names?.moves[m.num] || m.name
}

async function canLearn(mon: StoredMon, moveId: string): Promise<boolean> {
  const ultimate = ULTIMATE.find((u) => gameDex.moves.get(moveId).num === u.move)
  if (ultimate) return gameDex.species.get(mon.species).num === ultimate.species // seul le starter final du même type
  return learnsBy(gameDex.species.get(mon.species).id, moveId, 'T')
}

export async function tutorView(index: number): Promise<TutorView | null> {
  const id = await tutorMove(index)
  if (!id) return null
  const save = await loadSave()
  const names = await loadGameNames()
  const party = await Promise.all(
    save.party.map(async (m) => ({
      name: m.nickname || speciesName(names, m.species) || m.species,
      status: (m.egg !== undefined ? 'oeuf' : m.moves.includes(id) ? 'connue' : (await canLearn(m, id)) ? 'apte' : 'non') as TutorView['party'][number]['status'],
      moves: m.moves.map((mv) => moveLabel(mv, names))
    }))
  )
  return { move: moveLabel(id, names), party }
}

// Apprend l'attaque au monstre de la place `slot` ; `forget` = attaque remplacée quand il en connaît 4.
export async function tutorTeach(index: number, slot: number, forget?: number): Promise<{ ok: boolean; message: string }> {
  const id = await tutorMove(index)
  const save = await loadSave()
  const mon = save.party[slot]
  const names = await loadGameNames()
  if (!id || !mon || mon.egg !== undefined || mon.moves.includes(id) || !(await canLearn(mon, id))) return { ok: false, message: msg().cannotLearn }
  const pp = gameDex.moves.get(id).pp
  let message = msg().tmLearned(moveLabel(id, names))
  if (mon.moves.length < 4) {
    mon.moves.push(id)
    mon.pp?.push(pp)
    mon.ppUps?.push(0)
  } else {
    if (forget === undefined || !Number.isInteger(forget) || forget < 0 || forget >= mon.moves.length) return { ok: false, message: tr('Impossible.', 'Not possible.') }
    message = msg().tmForgot(moveLabel(mon.moves[forget], names), moveLabel(id, names))
    mon.moves[forget] = id
    if (mon.pp) mon.pp[forget] = pp
    if (mon.ppUps) mon.ppUps[forget] = 0
  }
  await writeSave(save)
  return { ok: true, message }
}

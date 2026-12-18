// Maître des attaques : attaques apprises par montée de niveau (l'espèce elle-même, niveau atteint), pas encore connues,
// comme GetMoveRelearnerMoves du jeu (ni pré-évolutions ni CT). Sans oeuf.
import { tr } from '@shared/lang/tr'
import type { RelearnInfo } from '@shared/relearner'
import type { StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { gameDex, levelMoves } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { msg } from './gameLang'
import { loadSave, writeSave } from './saveStore'

const label = (id: string, names: GameNames | null): string => {
  const m = gameDex.moves.get(id)
  return names?.moves[m.num] || m.name
}

async function learnable(mon: StoredMon): Promise<{ id: string; level: number }[]> {
  const sp = gameDex.species.get(mon.species)
  const best = new Map<string, number>()
  for (const { move, levels } of await levelMoves(sp.id)) for (const l of levels) if (l > 0 && l <= mon.level && (best.get(move) ?? 999) > l) best.set(move, l)
  return [...best]
    .filter(([id]) => !mon.moves.includes(id))
    .map(([id, level]) => ({ id, level }))
    .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))
}

export async function relearnInfo(slot: number): Promise<RelearnInfo | null> {
  const mon = (await loadSave()).party[slot]
  if (!mon) return null
  const names = await loadGameNames()
  const egg = mon.egg !== undefined
  return {
    egg,
    name: mon.nickname || speciesName(names, mon.species) || mon.species,
    known: mon.moves.map((m) => label(m, names)),
    moves: egg ? [] : (await learnable(mon)).map((m) => ({ id: m.id, name: label(m.id, names), level: m.level }))
  }
}

// Apprend `moveId` au monstre de la place `slot` ; `forget` = attaque remplacée quand il en connaît déjà 4.
export async function relearnTeach(slot: number, moveId: string, forget?: number): Promise<{ ok: boolean; message: string }> {
  const save = await loadSave()
  const mon = save.party[slot]
  const names = await loadGameNames()
  if (!mon || mon.egg !== undefined || !(await learnable(mon)).some((m) => m.id === moveId)) return { ok: false, message: msg().cannotLearn }
  const pp = gameDex.moves.get(moveId).pp
  let message = msg().tmLearned(label(moveId, names))
  if (mon.moves.length < 4) {
    mon.moves.push(moveId)
    mon.pp?.push(pp)
    mon.ppUps?.push(0)
  } else {
    if (forget === undefined || !Number.isInteger(forget) || forget < 0 || forget >= mon.moves.length) return { ok: false, message: tr('Impossible.', 'Not possible.') }
    message = msg().tmForgot(label(mon.moves[forget], names), label(moveId, names))
    mon.moves[forget] = moveId
    if (mon.pp) mon.pp[forget] = pp
    if (mon.ppUps) mon.ppUps[forget] = 0
  }
  await writeSave(save)
  return { ok: true, message }
}

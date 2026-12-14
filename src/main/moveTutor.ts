import { tr } from '@shared/lang/tr'
import { gameDex, GEN } from './gameData'
import { findMon } from './evolve'
import { msg } from './gameLang'
import type { GameNames } from '@shared/names'
import type { SaveData, StoredMon } from '@shared/mon'
import type { MoveLearnView } from '@shared/moveLearn'

// Attaques apprises par montée de niveau : proposer celles qui n'ont pas pu être apprises (4 attaques déjà)
// et réapprendre plus tard, depuis l'équipe, toute attaque de niveau inférieur ou égal (espèce et pré-évolutions).

function label(id: string, names: GameNames | null): string {
  const m = gameDex.moves.get(id)
  return names?.moves[m.num] || m.name
}

// Attaques par niveau <= niveau actuel (+ celles déjà apprises par CT/CS), de l'espèce et de ses pré-évolutions, non connues ; triées par niveau.
export async function relearnableMoves(mon: StoredMon): Promise<{ id: string; level: number }[]> {
  const prefix = `${GEN}L`
  const best = new Map<string, number>()
  let sp: ReturnType<typeof gameDex.species.get> | undefined = gameDex.species.get(mon.species)
  for (let guard = 0; sp?.exists && guard < 4; guard++) {
    const data = await gameDex.learnsets.get(sp.id)
    for (const [move, sources] of Object.entries(data.learnset ?? {})) {
      for (const s of sources) {
        if (!s.startsWith(prefix)) continue
        const l = Number(s.slice(prefix.length))
        if (Number.isFinite(l) && l <= mon.level && (best.get(move) ?? 999) > l) best.set(move, l)
      }
    }
    sp = sp.prevo ? gameDex.species.get(sp.prevo) : undefined
  }
  for (const id of mon.tmMoves ?? []) best.set(id, 0) // attaques déjà apprises par CT/CS (niveau 0 = « CT »)
  return [...best]
    .filter(([id]) => !mon.moves.includes(id))
    .map(([id, level]) => ({ id, level }))
    .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))
}

// Apprend tout de suite les attaques s'il reste de la place ; renvoie celles à proposer (4 attaques déjà).
export function learnOrDefer(mon: StoredMon, moves: string[], names: GameNames | null, out: string[]): string[] {
  const deferred: string[] = []
  for (const mv of moves) {
    if (mon.moves.includes(mv)) continue
    if (mon.moves.length < 4) {
      mon.moves.push(mv)
      mon.pp?.push(gameDex.moves.get(mv).pp)
      out.push(msg().tmLearned(label(mv, names)))
    } else deferred.push(mv)
  }
  return deferred
}

// Liste affichée par le panneau : attaques connues + attaques proposées (`only` = seulement celles-ci).
export async function moveLearnView(save: SaveData, uid: string, names: GameNames | null, only?: string[]): Promise<MoveLearnView | null> {
  const mon = findMon(save, uid)
  if (!mon || mon.egg !== undefined) return null // un oeuf n'apprend rien
  const all = await relearnableMoves(mon)
  const list = only ? all.filter((m) => only.includes(m.id)) : all
  const view = (id: string): { id: string; name: string; type: string; power: number; pp: number } => {
    const m = gameDex.moves.get(id)
    return { id, name: label(id, names), type: m.type, power: m.basePower, pp: m.pp }
  }
  return {
    monName: mon.nickname || names?.species[gameDex.species.get(mon.species).num] || gameDex.species.get(mon.species).name,
    known: mon.moves.map(view),
    moves: list.map((m) => ({ ...view(m.id), level: m.level }))
  }
}

// Apprend `moveId` (doit être réapprenable) ; `forget` = indice de l'attaque remplacée quand il en connaît 4.
export async function learnMove(save: SaveData, uid: string, moveId: string, forget: number | undefined, names: GameNames | null): Promise<{ ok: boolean; message: string }> {
  const mon = findMon(save, uid)
  if (!mon || mon.egg !== undefined) return { ok: false, message: tr('Impossible.', 'Not possible.') }
  if (!(await relearnableMoves(mon)).some((m) => m.id === moveId)) return { ok: false, message: msg().cantLearnIt }
  const pp = gameDex.moves.get(moveId).pp
  if (mon.moves.length < 4) {
    mon.moves.push(moveId)
    mon.pp?.push(pp)
    mon.ppUps?.push(0)
    return { ok: true, message: msg().tmLearned(label(moveId, names)) }
  }
  if (forget === undefined || !Number.isInteger(forget) || forget < 0 || forget >= mon.moves.length) return { ok: false, message: tr('Impossible.', 'Not possible.') }
  const old = mon.moves[forget]
  mon.moves[forget] = moveId
  if (mon.pp) mon.pp[forget] = pp
  if (mon.ppUps) mon.ppUps[forget] = 0
  return { ok: true, message: msg().tmForgot(label(old, names), label(moveId, names)) }
}

// Base secrète d'un ami (Émeraude) : les specials du script du propriétaire (personnage, déjà affronté, combat).
// Les phrases et la question viennent du script de la ROM.
import { baseOwner } from '@shared/coop/secretBases'
import type { SpecialCtx } from '@shared/scriptVm'
import { EM_SPECIAL_TRAINER_BATTLE } from '@shared/battleTent'
import { EM_SB_BATTLE, FLAG_HIDE_OWNER, SB_BATTLE_SPECIALS, SPECIAL_BATTLE_SECRET_BASE, VAR_OWNER_GFX, type SbVisit } from '@shared/secretBaseBattle'
import { friendBases, friendOwner } from '../net/secretBaseService'
import { sbBase, type SbDeps } from './secretBaseHost'

const VAR_RESULT = 0x800d

export type SbBattleDeps = SbDeps & { fight: (defeat: string) => Promise<boolean> }

export const isSbBattleSpecial = (id: number, ctx: SpecialCtx | undefined): boolean =>
  SB_BATTLE_SPECIALS.includes(id) || (id === EM_SPECIAL_TRAINER_BATTLE && ctx?.vars[0x8004] === SPECIAL_BATTLE_SECRET_BASE)

// Propriétaire de la base où l'on est : null chez soi ou si l'ami n'est plus là.
async function visit(d: SbDeps): Promise<SbVisit | null> {
  const name = baseOwner(d.dynamic(), await sbBase(), friendBases())
  if (!name) return null
  return (await window.api.sbCall('visit', name, friendBases()[name]?.id ?? 0, friendOwner(name))) as SbVisit | null
}

export async function sbBattleSpecial(id: number, ctx: SpecialCtx | undefined, d: SbBattleDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  if (id === EM_SB_BATTLE.ownerGfx) {
    const v = await visit(d)
    if (v) {
      vars[VAR_OWNER_GFX] = v.gfx
      ctx?.flags?.delete(FLAG_HIDE_OWNER)
    } else {
      delete vars[VAR_OWNER_GFX]
      ctx?.flags?.add(FLAG_HIDE_OWNER)
    }
    return 0
  }
  if (id === EM_SB_BATTLE.state) {
    const v = await visit(d)
    vars[0x8004] = v?.type ?? 0
    // sans équipe (ancien message, espèces inconnues) : il dit sa phrase d'après combat, sans proposer
    vars[VAR_RESULT] = !v || v.fought || !v.ready ? 1 : 0
    return vars[VAR_RESULT]
  }
  if (id === EM_SB_BATTLE.setBattled) {
    if (!d.silent) await window.api.sbCall('fought', (vars[VAR_RESULT] ?? 0) !== 0)
    return 0
  }
  // DoSpecialTrainerBattle : VAR_RESULT comme le jeu (1 gagné, 2 perdu)
  const v = d.silent ? null : await visit(d)
  vars[VAR_RESULT] = v?.ready ? ((await d.fight(v.defeat)) ? 1 : 2) : 0
  return vars[VAR_RESULT]
}

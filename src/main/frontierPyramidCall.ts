// Pyramide de Combat de la Zone de Combat : CallBattlePyramidFunction (VAR_0x8004 = sous-fonction, VAR_0x8005 / 0x8006 = données) et les
// quatre specials des objets tenus / du conseil du devin. Les 3 monstres du défi sont des COPIES (save.tent.run) ; le Sac de combat est
// à part (halls.pyramid.pyramid.bags) : la vraie équipe et le vrai Sac ne changent jamais.
import { MAX_STREAK, towerOf } from '@shared/frontier'
import { HALLS, hallActive, hallStreak, setHallActive, setHallStreak } from '@shared/frontierHalls'
import {
  BP, EM_PYRAMID_CHOOSE_ITEMS, EM_PYRAMID_HAVE_ITEMS, EM_PYRAMID_HINT, EM_PYRAMID_STORE_ITEMS, EM_PYRAMID_TOSS_ITEMS, LIGHT_SET, LIGHT_START, PD, PYRAMID_MAPS,
  bagAdd, grownLight, hintOf, newBattleBag, pickupItem, pyramidHintIndex, type PyramidBag
} from '@shared/frontierPyramid'
import { hallInit, VAR_RESULT, type HallCtx } from './frontierHall'
import { startRun } from './frontierRun'
import { itemLabel } from './bagUse'
import { loadGameNames } from './frNames'
import { ensureTrainers, floorOf, pyramidOf, remaining } from './pyramidLive'

const rng = Math.random
const u16 = (): number => Math.floor(rng() * 0x10000)
export const VAR_0x8000 = 0x8000
export const VAR_0x8001 = 0x8001

export const bagOf = (c: Pick<HallCtx, 'st' | 'lvl'>): PyramidBag => {
  const p = pyramidOf(c.st)
  return (p.bags[c.lvl] ??= newBattleBag())
}

// Texte du conseil après un combat (ShowPostBattleHintText) : {STR4} = phrase de la ROM
function hintText(c: HallCtx, talked: number): string {
  const t = c.f?.pyramid
  const pyr = pyramidOf(c.st)
  if (!t || !c.f) return ''
  const floor = floorOf(t, pyr, c.s.battleNum)
  const obj = floor.objects.find((o) => o.localId === talked && o.trainer)
  if (!obj) return ''
  const left = remaining({ floor, pyr })
  const cls = c.f.trainers[pyr.trainerIds[talked - 1]]?.cls
  const group = t.textGroups.find((g) => g[0] === cls)?.[1] ?? 0
  const type = t.hintTypes[talked - 1] ?? 0
  const h = hintOf({ type, dx: (floor.exit?.x ?? 0) - obj.x, dy: (floor.exit?.y ?? 0) - obj.y, hasExit: !!floor.exit, items: left.items, trainers: left.trainers })
  return t.hintTexts[group]?.[h.kind]?.[h.index] ?? ''
}

export async function pyramidCall(c: HallCtx): Promise<boolean> {
  const { s, f, st, h, lvl, streak, v, set } = c
  const talked = c.talked ?? 0
  const pyr = pyramidOf(st)
  const t = f?.pyramid
  switch (v[0]) {
    case BP.INIT: // InitPyramidChallenge : défi remis à zéro ; Sac de combat neuf si la série n'est pas en cours
      hallInit(c)
      if (!hallActive(st, h, 0, lvl)) pyr.bags[lvl] = newBattleBag()
      pyr.bags[lvl] ??= newBattleBag()
      pyr.flags = 0
      pyr.taken = []
      pyr.trainerIds = []
      towerOf(s).outcome = 0 // OnResume de l'étage lit le dernier résultat : jamais celui d'un ancien combat de la Tour
      startRun(s, lvl)
      return true
    case BP.GET_DATA: {
      const what = v[1]
      const open = what === PD.STREAK_OPEN || what === PD.ACTIVE_OPEN
      const l = what === PD.STREAK_50 || what === PD.ACTIVE_50 ? 0 : open ? 1 : lvl
      set(VAR_RESULT, what === PD.PRIZE ? st.prize : what === PD.STREAK || what === PD.STREAK_50 || what === PD.STREAK_OPEN ? hallStreak(st, h, 0, l) : what === PD.TRAINER_FLAGS ? pyr.flags : hallActive(st, h, 0, l) ? 1 : 0)
      return true
    }
    case BP.SET_DATA:
      if (v[1] === PD.PRIZE) st.prize = v[2]
      else if (v[1] === PD.ACTIVE) {
        setHallActive(st, h, 0, lvl, v[2] !== 0)
        if (v[2] === 0) s.run = undefined // fin du défi (défaite, ou partie quittée sans sauvegarder) : les copies disparaissent
      }
      else if (v[1] === PD.TRAINER_FLAGS) pyr.flags = v[2] & 0xff
      else if (v[1] === PD.STREAK && v[2] <= MAX_STREAK) setHallStreak(st, h, 0, lvl, v[2])
      return true
    case BP.SAVE: // SavePyramidChallenge : statut, pause, sauvegarde ; v[1] = 0 : fin du défi (les copies et leurs objets disparaissent)
      Object.assign(c.out, await c.save())
      if (v[1] === 0) s.run = undefined
      return true
    case BP.SET_PRIZE: st.prize = 0; return true // tables de lots vides dans la ROM lue : jamais de lot
    case BP.GIVE_PRIZE: set(VAR_RESULT, 0); return true
    case BP.SEED_FLOOR:
      pyr.randoms = [u16(), u16(), u16(), u16()]
      pyr.flags = 0
      pyr.taken = []
      pyr.trainerIds = []
      pyr.light = LIGHT_START
      return true
    case BP.SET_ITEM: { // l'objet de la Ball touchée (VAR_LAST_TALKED) : 0x8000 = objet, 0x8001 = quantité
      if (!t || !f) return true
      const floor = floorOf(t, pyr, s.battleNum)
      const id = pickupItem(t, lvl === 1, s.battleNum, streak, pyr.randoms, floor.trainers, talked)
      c.out.vars![VAR_0x8000] = id
      c.out.vars![VAR_0x8001] = 1
      return true
    }
    case BP.HIDE_ITEM:
      if (talked && !pyr.taken.includes(talked)) pyr.taken.push(talked)
      return true
    case BP.SET_TRAINERS: {
      if (!t || !f) return true
      ensureTrainers(f, pyr, floorOf(t, pyr, s.battleNum), streak, s.battleNum, rng)
      return true
    }
    case BP.SHOW_HINT: c.out.str = { 3: hintText(c, talked) }; return true
    case BP.UPDATE_STREAK: {
      const n = Math.min(999, hallStreak(st, h, 0, lvl) + 1)
      setHallStreak(st, h, 0, lvl, n)
      pyr.record[lvl] = Math.max(pyr.record[lvl] ?? 0, n)
      return true
    }
    case BP.LOCATION: set(VAR_RESULT, c.here?.group === 26 && c.here.index === PYRAMID_MAPS.floor ? 1 : c.here?.group === 26 && c.here.index === PYRAMID_MAPS.top ? 2 : 0); return true
    case BP.UPDATE_LIGHT: {
      // v[1] = rayon (réglage) ou pas, v[2] : 0 = fixer, 1 = grandir (le jeu répète jusqu'à VAR_RESULT = 2 : ici d'un coup)
      if (v[2] === LIGHT_SET) pyr.light = v[1]
      else {
        pyr.light = grownLight(pyr.light)
        set(VAR_RESULT, 2)
      }
      c.out.light = pyr.light
      return true
    }
    case BP.CLEAR_ITEMS: for (const m of s.run?.mons ?? []) m.heldItem = undefined; return true
    // 15 (palette de l'étage), 16 (menu Départ : l'écran), 17 (équipe remise : la vraie équipe n'a pas bougé) : rien ici
  }
  return true
}

// Specials du jeu rangés avec la Pyramide : objets tenus en sortie (versés dans le Sac de combat), conseil du devin
export async function pyramidHeld(id: number, c: HallCtx): Promise<boolean> {
  const bag = bagOf(c)
  const run = c.s.run
  if (id === EM_PYRAMID_HINT) { // VAR_0x8004 = série : réplique du devin (vingt tours) dans VAR_RESULT
    c.set(VAR_RESULT, pyramidHintIndex(c.v[0]))
    return true
  }
  if (id === EM_PYRAMID_HAVE_ITEMS) { // DoBattlePyramidMonsHaveHeldItem
    c.set(VAR_RESULT, run?.mons.some((m) => m.heldItem) ? 1 : 0)
    return true
  }
  if (id === EM_PYRAMID_STORE_ITEMS) { // TryStoreHeldItemsInPyramidBag : 0 = tout rangé, 1 = Sac plein (il reste des objets sur les copies)
    let full = false
    for (const m of run?.mons ?? []) {
      if (!m.heldItem) continue
      if (bagAdd(bag, m.heldItem, 1)) m.heldItem = undefined
      else full = true
    }
    c.set(VAR_RESULT, full ? 1 : 0)
    return true
  }
  if (id === EM_PYRAMID_TOSS_ITEMS || id === EM_PYRAMID_CHOOSE_ITEMS) {
    // Sac plein : ôter un objet du Sac de combat (TOSS) ou ranger l'objet d'un monstre (CHOOSE). VAR_0x8005 = choix + 1 (0 = montrer la liste)
    const toss = id === EM_PYRAMID_TOSS_ITEMS
    const holders = (run?.mons ?? []).filter((m) => m.heldItem)
    const pick = c.v[1]
    if (pick === 0) {
      const names = await loadGameNames()
      c.out.choose = { labels: toss ? bag.map((b) => `${itemLabel(b.key, names)} x${b.qty}`) : holders.map((m) => itemLabel(m.heldItem!, names)) }
    } else if (toss) bag.splice(pick - 1, 1)
    else {
      const m = holders[pick - 1]
      if (m?.heldItem && bagAdd(bag, m.heldItem, 1)) m.heldItem = undefined
    }
    return true
  }
  return false
}

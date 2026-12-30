// La 3D de l'Arène préparée dès que le combat s'annonce (même scène que les combats du jeu, game/battle3d/prelude) :
// mon premier monstre, puis les adversaires dès que l'aperçu les montre. Tout est libéré à la fin du combat.
// Sans 3D (réglage, ROM), prelude ne fait rien.
import { useEffect, useState } from 'react'
import type { SoonMon } from '@shared/api'
import type { PlaceQuery7 } from '@shared/battle7View'
import { host, readyAhead, startAhead, unhost } from '../game/battle3d/prelude'
import type { ArenaBattleSnap } from '../net/arenaBattle'
import { useArenaPick } from './arenaPick'

// la même demande que l'écran de combat : il reprend la scène préparée
const QUERY: PlaceQuery7 = { group: 0, index: 0, onTallGrass: false, duel: true }

/** l'écran d'attente reste au plus ce temps après la première vue : le même que le noir d'un combat du jeu (DRESS_MS) */
const HOLD_MS = 2300

const soon = (m: { dex: number; shiny: boolean; forme?: string; female?: boolean; form?: number }): SoonMon => ({
  dexNum: m.dex,
  shiny: m.shiny,
  gender: m.female ? 'F' : undefined,
  look: m.forme ? { forme: m.forme } : m.form ? { form: m.form } : undefined
})

/** vrai tant que l'écran d'attente doit rester : le combat est là, ses monstres pas encore */
export function useArena3d(b: ArenaBattleSnap): boolean {
  const { check } = useArenaPick()
  const lead = b.side === null ? undefined : check?.mons[0]
  useEffect(() => {
    if (!b.id) return
    void host(QUERY, async () => (lead ? [soon(lead)] : []))
    return () => unhost()
  }, [b.id])
  const foes = b.preview?.foe
  useEffect(() => {
    if (!b.id || !foes?.length || b.view) return
    let alive = true
    void startAhead(QUERY, foes.map((m) => soon({ dex: m.dexNum, shiny: m.shiny, female: m.gender === 'F', form: m.form })), () => alive)
    return () => {
      alive = false
    }
  }, [b.id, foes])
  // sans aperçu, les adversaires ne sont connus qu'à la première vue
  const [shown, setShown] = useState<string | null>(null)
  const seen = !!b.view
  useEffect(() => {
    if (!b.id || !b.view) return
    const { foe, foe2, player, player2 } = b.view
    const id = b.id
    let alive = true
    void readyAhead(QUERY, [foe, foe2, player, player2].flatMap((m) => (m ? [m] : [])), () => alive, HOLD_MS)
      .catch(() => undefined)
      .then(() => alive && setShown(id))
    return () => {
      alive = false
    }
  }, [b.id, seen])
  return seen && shown !== b.id
}

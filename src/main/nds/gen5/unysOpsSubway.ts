// Commandes du Métro de Combat (module 1 : 1000 à 1003) -> « u_sub » (shared/unysRunSubway), avec les phrases des
// dresseurs et les neuf quais.
import { isVar, val, type Family, type Flow, type OpContext } from './unysOpKit'
import { NEW_FRAME } from './unysOpsWorld'

const PLUGIN = 1
const TOOL = 1003
const CHECK_PARTY = 432 // [règlement, variable] : l'équipe convient-elle ?
const LINES_PER_TRAINER = 3
const PLATFORM = [11, 15] // case d'arrivée sur un quai (position du code : 11,5 ; 15,5)

function lines(x: OpContext): number {
  const data = x.city.subway()!
  const first = x.text(data.banks.lines, 0, false, true)
  for (let i = 1; i < data.trainers.length * LINES_PER_TRAINER; i++) x.text(data.banks.lines, i, false, true)
  return first
}

export const unysSubwayOps: Family = (c, x): Flow | null => {
  if (x.plugin !== PLUGIN || (c.id !== CHECK_PARTY && (c.id < 1000 || c.id > TOOL))) return null
  const data = x.city.subway()
  if (!data) return 'stop'
  if (c.id === 1000 || c.id === 1002) return 'next'
  const spots = data.zones.flatMap((zone) => {
    const to = x.place(zone, PLATFORM[0], PLATFORM[1])
    return to ? [to.group, to.index, to.x, to.y] : [0, 0, 0, 0]
  })
  const head = ['u_sub', c.id, c.id === TOOL ? lines(x) : 0, 0, ...spots, NEW_FRAME, Math.max(0, data.zones.indexOf(x.zone))] as const
  const a = c.args
  if (c.id === CHECK_PARTY) x.push([...head, val(a[0]), val(a[1])])
  else x.push(c.id === TOOL ? [...head, a[0], val(a[1]), val(a[2]), isVar(a[3]) ? val(a[3]) : 0] : [...head, val(a[0]), val(a[1])])
  return 'next'
}

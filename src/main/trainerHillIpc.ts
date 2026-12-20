// Point d'entrée unique de la Butte d'entraînement pour le renderer (canal hill:call) : specials, plan de l'étage, textes, fin de combat, temps.
import { floorOfMap } from '@shared/trainerHill'
import { hillBeaten, hillEnd, hillRecords, hillSpecial, hillTalk, hillTime, loadHill } from './trainerHill'
import { challengeEnter } from './challengeEnter'
import { hillFloorCells } from './trainerHillMap'

type Here = { group: number; index: number } | null
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const hereOf = (v: unknown): Here => (v && typeof v === 'object' && Number.isInteger((v as Here)!.group) && Number.isInteger((v as Here)!.index) ? (v as Here) : null)

async function floorOf(here: Here): Promise<number> {
  const d = await loadHill()
  return d && here ? floorOfMap(d.maps, here.group, here.index) : -1
}

export async function hillCall(op: string, a: unknown[]): Promise<unknown> {
  switch (op) {
    case 'special': // (v, here, dernier PNJ parlé)
      return hillSpecial([num((a[0] as number[])?.[0]), num((a[0] as number[])?.[1]), num((a[0] as number[])?.[2])], hereOf(a[1]), num(a[2]))
    case 'floor': // (here) : cases de l'étage
      return hereOf(a[0]) ? hillFloorCells(hereOf(a[0])!.group, hereOf(a[0])!.index) : null
    case 'talk': { // (here, numéro du dresseur) : textes et « déjà battu »
      const f = await floorOf(hereOf(a[0]))
      return f < 0 ? null : { floor: f, ...(await hillTalk(f, num(a[1]))) }
    }
    case 'beaten': { // (here, numéro) : déjà battu ?
      const f = await floorOf(hereOf(a[0]))
      return f < 0 ? true : hillBeaten(f, num(a[1]))
    }
    case 'end': { // (here, numéros battus, gagné)
      const f = await floorOf(hereOf(a[0]))
      if (f >= 0) await hillEnd(f, ((a[1] as number[]) ?? []).map(num), a[2] === true)
      return (await loadHill())?.maps.entrance ?? null // perdu : l'hôte y ramène le joueur
    }
    case 'enter': { // (here) : arrivée sur une carte, défis quittés en route abandonnés ; rend l'état du chronomètre
      const here = hereOf(a[0])
      if (here) await challengeEnter(here)
      return hillTime()
    }
    case 'time':
      return hillTime()
    case 'records':
      return hillRecords()
  }
  return null
}

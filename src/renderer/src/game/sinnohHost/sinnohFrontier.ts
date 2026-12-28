// Comptoir de la Tour de Combat, côté fenêtre : choix de l'équipe (l'écran d'équipe habituel), messages, combats.
import { dsModeSize, dsTowerSeries, type DsTowerAsk, type DsTowerOpen, type DsTowerUi, type DsTutorMove } from '@shared/sinnohFrontierFlow'
import { boxAt, setBox } from '../sinnohBoxStore'
import { arcadeCounter } from './sinnohArcade'
import { castleCounter } from './sinnohCastle'
import { recordsBoard, recordsMon } from './sinnohRecords'
import { tr } from '@shared/lang/tr'
import { factoryCounter } from './sinnohFactory'
import { hallCounter } from './sinnohHall'
import type { HostDeps, HostPart } from './types'

let opened: DsTowerOpen | null = null
let size = 3
let picked = 0
let banned: number[] = []

export const sinnohFrontierHost: HostPart = (op, args, d) => {
  if (op !== 'frontier') return null
  // sans choix possible (script silencieux) : le personnage s'arrête poliment
  if (d.silent || !d.pickParty || !d.ask) return 0
  return towerCall(args, d)
}

const ask = <T = number>(req: DsTowerAsk): Promise<T> => window.api.sinnohTower(req) as Promise<T>

/** Les créatures une à une dans l'écran d'équipe ; annuler rend 0 (le script dit au revoir). */
async function pickTeam(d: HostDeps): Promise<void> {
  const excluded = await ask<number[]>({ op: 'excluded' })
  const slots: number[] = []
  while (slots.length < size) {
    const i = await d.pickParty!([...excluded, ...slots], tr(`Choisis le monstre ${slots.length + 1} sur ${size}.`, `Pick ${slots.length + 1} of ${size}.`))
    if (i < 0) break
    slots.push(i)
  }
  picked = slots.length === size ? await ask({ op: 'picked', slots }) : 0
}

const CANCEL = 0xfffe // liste d'attaques quittée

async function towerCall([what, a, b, c, e]: unknown[], d: HostDeps): Promise<number> {
  const ui: DsTowerUi = { ask, say: d.message, yesNo: d.ask!, fight: (id, defeat) => d.fight(id, defeat) }
  switch (what) {
    case 'factory': return factoryCounter(d, ask, Number(a) === 1)
    case 'hall': return hallCounter(d, ask, Number(a) === 1)
    case 'arcade': return arcadeCounter(d, ask, Number(a) === 1)
    case 'castle': return castleCounter(d, ask, Number(a) === 1)
    case 'records': return recordsBoard(d, ask, Number(a), Number(b), Number(c))
    case 'hallmon': return recordsMon(d, ask, Number(a))
    case 'bp': return ask({ op: 'bp', action: Number(a) as 0 | 1 | 2 | 3, value: Number(b) })
    case 'buyitem': return ask({ op: 'buyitem', id: Number(a), count: Number(b), price: Number(c) })
    case 'teach': return ask({ op: 'teach', slot: Number(a), at: Number(b), move: Number(c), price: Number(e) })
    case 'box': {
      // boîte des PCo (la troisième après l'argent et les jetons) ; `c` = achat pas encore livré
      const was = boxAt(2)
      if (Number(a) === 1) setBox(2, null)
      else if (Number(a) === 0 || was) {
        const points = await ask<number>({ op: 'bp', action: 0, value: 0 })
        setBox(2, { line: was?.line ?? (String(b) || '{DS0} PCo'), title: '', amount: points - Number(c ?? 0) })
      }
      return 0
    }
    case 'tutorcount': return (await ask<DsTutorMove[]>({ op: 'tutormoves', slot: Number(a), tutor: Number(b) })).length ? 1 : 0
    case 'tutorprice': return ask({ op: 'tutorprice', move: Number(a) })
    case 'tutorpick': {
      const moves = await ask<DsTutorMove[]>({ op: 'tutormoves', slot: Number(a), tutor: Number(b) })
      const i = await d.choose(moves.map((m) => `${m.name} : ${m.cost} PCo`), true)
      return i < 0 ? CANCEL : moves[i].move
    }
    case 'open': {
      opened = await ask<DsTowerOpen | null>({ op: 'open' })
      if (!opened) return 0
      if (!opened.running) return 1
      // une série au repos : elle reprend d'office, comme dans la ROM
      await d.message(opened.texts.counter[16])
      await ask({ op: 'resume' })
      await d.message(opened.texts.counter[11])
      await dsTowerSeries(ui, opened)
      return 2
    }
    case 'mode': {
      const ok = await ask({ op: 'mode', mode: Number(a) })
      size = dsModeSize(Number(a) === 1 ? 'double' : 'single')
      if (!ok && opened) await d.message(opened.texts.counter[2])
      return ok
    }
    case 'func': {
      if (Number(a) === 30) return pickTeam(d).then(() => 0)
      return Number(a) === 31 ? picked : ask({ op: 'func', func: Number(a), arg: Number(b) })
    }
    case 'banseen':
      banned = await ask<number[]>({ op: 'banseen' })
      return banned.length
    case 'banned': return banned[Number(a)] ?? 0
    case 'run': {
      if (!opened || !(await ask<boolean>({ op: 'enter' }))) return 0
      await d.message(opened.texts.counter[11])
      await dsTowerSeries(ui, opened)
      return 1
    }
  }
  return 0
}

// Tour de Combat (Platine, HeartGold ensuite) : la série vue par l'écran, du premier combat au dernier. Les règles,
// les textes et le résultat viennent du processus principal (main/sinnohFrontierDesk) ; ici, on enchaîne.
import type { DsFrontierMode } from './sinnohFrontier'

export type DsTowerAsk =
  | { op: 'open' } // le joueur parle au comptoir
  | { op: 'mode'; mode: number }
  | { op: 'func'; func: number; arg: number } // question posée par le script du comptoir
  | { op: 'excluded' } // places de l'équipe qui ne peuvent pas entrer
  | { op: 'picked'; slots: number[] }
  | { op: 'banseen' } // numéros des espèces interdites déjà vues
  | { op: 'enter' }
  | { op: 'next' }
  | { op: 'result' }
  | { op: 'rest' | 'resume' | 'abandon' }
  | DsBpAsk
  | import('./sinnohFactory').DsFactoryAsk
  | import('./sinnohHall').DsHallAsk
  | import('./sinnohArcade').DsArcadeAsk
  | import('./sinnohCastle').DsCastleAsk
  | import('./sinnohRecords').DsRecordsAsk

/** Points de combat : lire (0), donner (1), retirer (2), en avoir assez (3) ; achats et maîtres. */
export type DsBpAsk =
  | { op: 'bp'; action: 0 | 1 | 2 | 3; value: number }
  | { op: 'buyitem'; id: number; count: number; price: number }
  | { op: 'tutormoves'; slot: number; tutor: number }
  | { op: 'tutorprice'; move: number }
  | { op: 'teach'; slot: number; at: number; move: number; price: number }

export interface DsTutorMove {
  move: number
  cost: number
  name: string
}

/** Textes de la ROM, emplacements {DS0}, {DS1} à remplir. */
export interface DsTowerTexts {
  counter: string[]
  room: string[]
}

export interface DsTowerOpen {
  texts: DsTowerTexts
  running: boolean // une série au repos attend
  player: string
  rival: string
}

export interface DsTowerNext {
  id: number // numéro de dresseur à donner au combat
  inSeries: number // 1 à 7
  brain: 0 | 1 | null
  intro: string
  win: string
  lose: string
}

export interface DsTowerResultView {
  won: boolean
  over: boolean
  points: number
  brain: 0 | 1 | null
}

export interface DsTowerUi {
  ask: <T = number>(req: DsTowerAsk) => Promise<T>
  say: (text: string) => Promise<void>
  yesNo: (text: string) => Promise<boolean>
  fight: (id: number, defeat: string) => Promise<unknown>
}

export const dsModeSize = (mode: DsFrontierMode): number => (mode === 'double' ? 4 : mode === 'multi' ? 2 : 3)

export const dsFill = (text: string, ...values: (string | number)[]): string => text.replace(/\{DS(\d+)\}/g, (m, n: string) => String(values[Number(n)] ?? m))

/** Joue la série jusqu'au dernier combat, au repos ou à l'abandon. Sortie anormale : la série est mise au repos. */
export async function dsTowerSeries(ui: DsTowerUi, open: DsTowerOpen): Promise<void> {
  const { counter, room } = open.texts
  let done = false
  try {
    for (;;) {
      const next = await ui.ask<DsTowerNext | null>({ op: 'next' })
      if (!next) {
        // l'équipe inscrite n'est plus complète : la série s'arrête
        await ui.say(dsFill(counter[91], 3))
        await ui.ask({ op: 'abandon' })
        done = true
        return
      }
      if (next.brain === null) await ui.say(next.intro)
      else {
        await ui.say(room[14])
        await ui.say(dsFill(room[next.brain ? 16 : 15], open.player, open.rival))
      }
      await ui.fight(next.id, next.lose)
      const end = await ui.ask<DsTowerResultView | null>({ op: 'result' })
      if (!end) return // le combat n'a pas eu de fin : la série se reprend au comptoir
      if (!end.won) {
        done = true
        await ui.say(next.win)
        await ui.say(counter[53])
        return
      }
      if (end.over) {
        done = true
        if (end.brain !== null) {
          await ui.say(room[end.brain ? 18 : 17])
          await ui.say(dsFill(counter[13], open.player, end.points))
        } else {
          await ui.say(counter[12])
          await ui.say(dsFill(counter[58], open.player, end.points))
        }
        return
      }
      await ui.say(room[0])
      for (;;) {
        if (await ui.yesNo(dsFill(room[1], next.inSeries + 1))) break
        if (await ui.yesNo(room[2])) {
          await ui.ask({ op: 'rest' })
          done = true
          await ui.say(room[4])
          return
        }
        if (await ui.yesNo(room[3])) {
          await ui.ask({ op: 'abandon' })
          done = true
          await ui.say(counter[53])
          return
        }
      }
    }
  } finally {
    if (!done) await ui.ask({ op: 'rest' }).catch(() => undefined)
  }
}

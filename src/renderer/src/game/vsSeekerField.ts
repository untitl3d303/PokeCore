// Cherche VS sur la carte (Rouge Feu / Vert Feuille), comme vs_seeker.c :
// utilisation depuis le Sac -> deux bips -> chaque dresseur visible répond (« ! » pas encore battu, « X » non, « !! » revanche) ;
// ceux qui veulent leur revanche attendent qu'on leur parle (special 57/58 + trainerbattle type 5/7 de leurs scripts ROM).
// Changement de carte, ou 100 pas après l'utilisation : plus personne n'attend.
import { tr } from '@shared/lang/tr'
import type { MoveAct } from '@shared/movement'
import { BIKE_TEXT } from '@shared/bike'
import {
  anyoneToSeek,
  inRematchTable,
  rematchTrainerId,
  seekerReplies,
  shouldTryRematch,
  VS_CHARGE_STEPS,
  VS_SE_BEEP,
  VS_SE_FOUND,
  vsInRange,
  type SeekerTrainer,
  type VsSeekerData
} from '@shared/vsSeeker'

export const SPECIAL_SHOULD_TRY_REMATCH = 57
export const SPECIAL_READY_FOR_REMATCH = 58

export interface SeekerUseCtx {
  forget?(flags: number[]): Promise<void>
  group: number
  index: number
  player: { x: number; y: number }
  trainers: (SeekerTrainer & { x: number; y: number })[] // dresseurs présents sur la carte (base = numéro de leur trainerbattle)
  flags: Set<number>
  say: (text: string) => Promise<void>
  move: (localId: number, acts: MoveAct[]) => void
  se: (id: number) => void
  lock: (on: boolean) => void
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const FRAME = 1000 / 60

export class VsSeekerField {
  data: VsSeekerData | null = null
  private waiting = new Set<number>() // objets (localId) qui attendent leur revanche
  private charging: number | null = null // pas depuis la dernière utilisation réussie

  async load(): Promise<void> {
    this.data = await window.api.vsSeekerGet()
  }

  // MapResetTrainerRematches : nouvelle carte
  reset(): void {
    this.waiting.clear()
    this.charging = null
  }

  // Un pas ; vrai = les dresseurs ont cessé d'attendre (marques à rafraîchir).
  step(): boolean {
    if (this.charging === null) return false
    if (++this.charging < VS_CHARGE_STEPS) return false
    this.reset()
    return true
  }

  waitingIds(): number[] {
    return [...this.waiting]
  }

  // Specials 57 (ShouldTryRematchBattle) et 58 (IsTrainerReadyForRematch) ; null = pas un special du Cherche VS.
  special(id: number, trainer: number, talked: number | undefined, flags: Set<number>): number | null {
    if (!this.data || (id !== SPECIAL_SHOULD_TRY_REMATCH && id !== SPECIAL_READY_FOR_REMATCH)) return null
    const waiting = talked !== undefined && this.waiting.has(talked)
    const fought = (t: number): boolean => flags.has(0x500 + t)
    if (id === SPECIAL_SHOULD_TRY_REMATCH) return shouldTryRematch(this.data.rows, trainer, waiting, fought) ? 1 : 0
    return waiting && inRematchTable(this.data.rows, trainer) ? 1 : 0
  }

  // trainerbattle de revanche : équipe à affronter si l'objet à qui on parle attend (0 = pas prêt).
  rematchFor(base: number, talked: number | undefined, flags: Set<number>): number {
    if (!this.data || talked === undefined || !this.waiting.has(talked) || !inRematchTable(this.data.rows, base)) return 0
    const has = (f: number): boolean => flags.has(f)
    return rematchTrainerId(this.data.rows, base, (t) => has(0x500 + t), has) || 0
  }

  // Équipe de revanche pour « Dresseurs reset » : la suivante de la table de la ROM si elle existe, sinon la même.
  strongerTeam(base: number, flags: Set<number>): number {
    if (!this.data) return base
    const has = (f: number): boolean => flags.has(f)
    return rematchTrainerId(this.data.rows, base, (t) => has(0x500 + t), has) || base
  }

  // Victoire de revanche : l'objet n'attend plus (ClearRematchStateOfLastTalked).
  done(talked: number | undefined): void {
    if (talked !== undefined) this.waiting.delete(talked)
  }

  async use(c: SeekerUseCtx): Promise<void> {
    const d = this.data
    const check = await window.api.vsSeekerCheck(c.group, c.index)
    if (check.status === 'notHere') return c.say(BIKE_TEXT.notHere)
    if (check.status === 'battery') return c.say(d ? d.texts.battery.replace('{STR1}', String(check.left)) : tr(`Pas assez de batterie. Encore ${check.left} pas.`, `Not enough battery. ${check.left} more steps.`))
    const fought = (t: number): boolean => c.flags.has(0x500 + t)
    if (!d) {
      // Sinnoh : les dresseurs battus des environs ne le sont plus
      const again = c.trainers.filter((t) => fought(t.base) && vsInRange(c.player.x, c.player.y, t.x, t.y))
      if (!again.length || !c.forget) return c.say(tr('Aucun dresseur à défier à nouveau ici.', 'No Trainer to battle again here.'))
      c.se(VS_SE_BEEP)
      await c.forget(again.map((t) => 0x500 + t.base))
      await window.api.vsSeekerDrain()
      return c.say(tr('Des dresseurs veulent de nouveau combattre !', 'Some Trainers want to battle again!'))
    }
    const seen = c.trainers.filter((t) => vsInRange(c.player.x, c.player.y, t.x, t.y))
    if (!anyoneToSeek(seen, d.rows, fought)) return c.say(d.texts.none)
    c.lock(true)
    try {
      // FLDEFF_USE_VS_SEEKER : deux bips à 11 images d'écart, puis les réponses
      c.se(VS_SE_BEEP)
      await sleep(16 * FRAME)
      c.se(VS_SE_BEEP)
      await sleep(30 * FRAME)
      await window.api.vsSeekerDrain()
      const replies = seekerReplies(seen, d.rows, fought, () => Math.random() * 100)
      let found = false
      for (const [localId, reply] of replies) {
        if (reply === 'unfought') c.move(localId, [{ k: 'emote', e: 'exclamation' }])
        else if (reply === 'no') c.move(localId, [{ k: 'emote', e: 'x' }])
        else {
          found = true
          this.waiting.add(localId)
          c.move(localId, [{ k: 'inplace', d: 'down', frames: 8 }, { k: 'emote', e: 'doubleExclamation' }]) // WALK_IN_PLACE_FASTER_DOWN
        }
      }
      if (found) {
        c.se(VS_SE_FOUND)
        this.charging = 0
      }
      await sleep(48 * FRAME)
      if (!found && ![...replies.values()].includes('unfought')) await c.say(d.texts.notReady)
    } finally {
      c.lock(false)
    }
  }
}

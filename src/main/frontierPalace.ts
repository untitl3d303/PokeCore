// Palais de combat de la Zone de Combat : fonctions CallBattlePalaceFunction (VAR_0x8004 = sous-fonction, VAR_0x8005 / 0x8006 = données).
import { speechText } from '@shared/battleTent'
import { PALACE_COMMENT, PALACE_GET, PALACE_INCREMENT, PALACE_INIT, PALACE_INTRO, PALACE_SAVE, PALACE_SET, palaceComment } from '@shared/frontierHalls'
import { loadGameNames } from './frNames'
import { VAR_RESULT, hallGet, hallIncrement, hallInit, hallSet, type HallCtx } from './frontierHall'

// Phrase d'avant combat du dresseur tiré (aussi appelée par l'Arène), dans gStringVar4 ; rien pour le maître.
export async function opponentIntro(c: HallCtx): Promise<void> {
  const tr = c.st.brain ? undefined : c.f?.trainers[c.s.opponent]
  const names = await loadGameNames()
  c.out.str = { 3: tr ? speechText(tr.before, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '' }
}

export async function palaceCall(c: HallCtx): Promise<boolean> {
  switch (c.v[0]) {
    case PALACE_INIT: hallInit(c); return true
    case PALACE_GET: hallGet(c); return true
    case PALACE_SET: hallSet(c); return true
    case PALACE_COMMENT: c.set(VAR_RESULT, palaceComment(c.streak, Math.random)); return true
    case PALACE_INTRO: await opponentIntro(c); return true
    case PALACE_INCREMENT: hallIncrement(c); return true
    case PALACE_SAVE: Object.assign(c.out, await c.save()); return true
  }
  c.set(VAR_RESULT, 0) // 4 (choix de l'adversaire, inutilisé : tower_setopponent le remplace), 8 et 9 (prix, jamais appelés par le Palais)
  return true
}

// Fan Club des dresseurs de Safrania (Rouge Feu / Vert Feuille) : specials 163 à 169, sur variables et drapeaux.
// Numéros de variables et de drapeaux lus dans le code de la ROM (vérifiés par main/romKantoStory.test.ts).
export const FAN_IS_FAN = 163 // le membre VAR_0x8004 est-il fan du joueur ?
export const FAN_COUNT = 164
export const FAN_TRAINER_NAME = 165 // nom du dresseur que ce membre préfère -> {STR_VAR_1}
export const FAN_LOSE = 167 // perte de fans au fil des heures : seulement à partir de 5 fans (jamais sans combats en lien)
export const FAN_FIRST_DONE = 168
export const FAN_GAME_CLEAR = 169 // Panthéon : les trois premiers fans
export const FAN_TRY_GAIN = 170 // victoire à la Ligue : le compteur avance (même numéro interne qu'à Émeraude, autres variables)
export const KANTO_FAN_SPECIALS = [FAN_IS_FAN, FAN_COUNT, FAN_TRAINER_NAME, FAN_LOSE, FAN_FIRST_DONE, FAN_GAME_CLEAR]

export const VAR_FAN_CLUB = 0x4038 // bits 0-6 minuteur, bit 7 premiers fans reçus, bits 8-15 un par membre
export const VAR_FAN_TIMER = 0x4039
export const VAR_FAN_SCENE = 0x4073
export const FAN_HIDE_FLAGS = [108, 109, 110, 111] // membres cachés avant le Panthéon
const GOT_FIRST = 0x80
const FIRST_FANS = 0x0700
// membres qui préfèrent un champion plutôt que le rival : rang dans `names` (lus dans la ROM)
const PREFERS: Record<number, number> = { 4: 0, 6: 1 }

export interface FanState {
  vars: Record<number, number>
  setFlag(f: number, on: boolean): void
  buffers: string[]
  names: string[] // les deux champions cités par le special 165
}

export function kantoFanSpecial(id: number, s: FanState, member: number): number | undefined {
  const v = s.vars[VAR_FAN_CLUB] ?? 0
  const fan = (i: number): number => (v >> (8 + i)) & 1
  if (id === FAN_IS_FAN) return member >= 0 && member < 8 ? fan(member) : 0
  if (id === FAN_COUNT) return [0, 1, 2, 3, 4, 5, 6, 7].reduce((n, i) => n + fan(i), 0)
  if (id === FAN_TRAINER_NAME) s.buffers[0] = s.names[PREFERS[member]] || '{RIVAL}'
  if (id === FAN_TRY_GAIN) {
    // un fan de plus à 20 points, seulement sous 3 fans : ici on en a toujours 3, le compteur s'arrête à 20
    const next = Math.min(20, (v & 0x7f) + ([2, 1, 2, 1][member] ?? 2))
    if (s.vars[VAR_FAN_SCENE] === 2) s.vars[VAR_FAN_CLUB] = (v & ~0x7f) | next
    return (s.vars[VAR_FAN_CLUB] ?? 0) & 0x7f
  }
  if (id === FAN_FIRST_DONE) s.vars[VAR_FAN_CLUB] = v | GOT_FIRST
  if (id === FAN_GAME_CLEAR && !(v & GOT_FIRST)) {
    s.vars[VAR_FAN_CLUB] = v | GOT_FIRST | FIRST_FANS
    s.vars[VAR_FAN_TIMER] = 0
    for (const f of FAN_HIDE_FLAGS) s.setFlag(f, false)
    s.vars[VAR_FAN_SCENE] = 1
  }
  return undefined
}

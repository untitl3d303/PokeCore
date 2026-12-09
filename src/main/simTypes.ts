import type { Side } from '@pkmn/sim'

// Un monstre en combat, tel que le simulateur le donne.
export type SimMon = Side['active'][number]

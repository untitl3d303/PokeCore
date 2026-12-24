// Capture guidée de Timmy (Émeraude, Route 102) : monstres lus dans la ROM.
// - EM160 StartWallyTutorialBattle : CreateMaleMon(gEnemyParty, espèce, niveau) = le monstre sauvage (1er appel, 3 arguments).
// - EM303 LoadWallyZigzagoon : CreateMon(gPlayerParty, espèce, niveau, IV au hasard...) puis SetMonData x5 (talent, 4 attaques) :
//   la fonction est exécutée dans l'émulateur Thumb, chaque SetMonData est relevé (champ r1, valeur 16 bits pointée par r2).
import { nationalOf } from '@shared/dexOrder'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import { thumbCalls } from '@shared/romScan'
import { Cpu, Memory } from '@shared/thumb'
import type { WallyBattle } from '@shared/wallyBattle'
import { findDexOrder } from './gbaDexOrder'
import { engineOf, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'

const BASE = 0x08000000
const EM_WALLY_TUTORIAL = EM_SPECIAL_ONLY + 160
const EM_LOAD_WALLY_MON = EM_SPECIAL_ONLY + 303
const MON_DATA_MOVE1 = 13 // champs MOVE1..MOVE4 = 13..16 (même numérotation dans toute la 3e génération)

// Rouge Feu / Vert Feuille, special 157 StartOldManTutorialBattle : CreateMaleMon(gEnemyParty, espèce, niveau). Le vieil
// homme n'envoie aucun monstre : `ally` est un bouche-trou pour le simulateur, jamais affiché (Rattata, Charge).
const FR_OLD_MAN = 157
const DUMMY_ALLY = { species: 19, level: 5, moves: [33] }
function extractOldMan(r: Reader): WallyBattle | null {
  const start = specialFunc(r, FR_OLD_MAN)
  if (start === null) return null
  const call = thumbCalls(r.rom, start + BASE, 40).calls[0]
  const [mon, species, level] = call?.args ?? []
  if (mon == null || mon >>> 24 !== 2 || species == null || level == null || level < 1 || level > 100) return null
  const foe = nationalOf(findDexOrder(r), species)
  return foe > 0 ? { oldMan: true, foe: { species: foe, level }, ally: DUMMY_ALLY } : null
}

export function extractWallyBattle(r: Reader): WallyBattle | null {
  if (engineOf(r) === 'firered') return extractOldMan(r)
  if (engineOf(r) !== 'emerald') return null
  const start = specialFunc(r, EM_WALLY_TUTORIAL)
  const load = specialFunc(r, EM_LOAD_WALLY_MON)
  if (start === null || load === null) return null
  const sc = thumbCalls(r.rom, start + BASE, 80).calls
  const foeCall = sc.find((c) => c.args[0] !== null && c.args[0] >>> 24 === 2 && c.args[1] !== null && c.args[2] !== null && c.args[2] >= 1 && c.args[2] <= 100)
  const lc = thumbCalls(r.rom, load + BASE, 120).calls
  const create = lc.find((c) => c.args[1] !== null && c.args[2] !== null && c.args[2] >= 1 && c.args[2] <= 100)
  const setData = lc.find((c) => c !== create && c.args[1] === MON_DATA_MOVE1)?.target
  if (!foeCall || !create || setData === undefined) return null

  // attaques : SetMonData(mon, champ, &valeur) relevés dans l'émulateur (CreateMon sauté)
  const mem = new Memory(r.rom)
  const cpu = new Cpu(mem)
  const moves = [0, 0, 0, 0]
  cpu.hook = (addr, c) => {
    if (addr === create.target) return true
    if (addr !== setData) return false
    const field = c.r[1]
    if (field >= MON_DATA_MOVE1 && field < MON_DATA_MOVE1 + 4) moves[field - MON_DATA_MOVE1] = mem.r16(c.r[2])
    return true
  }
  cpu.call(load + BASE + 1, [], 4000)
  if (!moves[0]) return null

  const order = findDexOrder(r)
  const foe = nationalOf(order, foeCall.args[1] as number)
  const ally = nationalOf(order, create.args[1] as number)
  if (foe <= 0 || ally <= 0) return null
  return {
    foe: { species: foe, level: foeCall.args[2] as number },
    ally: { species: ally, level: create.args[2] as number, moves: moves.filter((m) => m > 0) }
  }
}

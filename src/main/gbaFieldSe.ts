// Bruits de VOL, FLASH et PLONGÉE : la console les joue depuis son code. Les bruits d'attaque se suivent : leurs numéros se
// déduisent de celui de Coupe (lu dans la ROM), et ne sont gardés que si la ROM les passe bien à la même fonction « jouer ».
import type { Reader } from './gbaMaps'

const OFFSETS = { flySe: 30, flashSe: 79, diveSe: 105 } as const

export function fieldSounds(r: Reader, cutSe: number | null): Record<keyof typeof OFFSETS, number | null> {
  const found = { flySe: null, flashSe: null, diveSe: null } as Record<keyof typeof OFFSETS, number | null>
  if (cutSe === null) return found
  // appels « mov r0,#n ; bl f » de tout le code : n -> fonctions appelées
  const calls = new Map<number, Map<number, number>>()
  const wanted = new Set([cutSe, ...Object.values(OFFSETS).map((d) => cutSe + d)])
  for (let pc = 0; pc + 6 <= r.rom.length; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xff00) !== 0x2000 || !wanted.has(ins & 0xff)) continue
    const hi = r.u16(pc + 2)
    const lo = r.u16(pc + 4)
    if ((hi & 0xf800) !== 0xf000 || (lo & 0xf800) !== 0xf800) continue
    const target = pc + 6 + ((((hi & 0x7ff) << 21) >> 9) | ((lo & 0x7ff) << 1))
    let by = calls.get(ins & 0xff)
    if (!by) calls.set(ins & 0xff, (by = new Map()))
    by.set(target, (by.get(target) ?? 0) + 1)
  }
  // la fonction « jouer » : celle qui reçoit à la fois le bruit de Coupe et les trois autres (128 seul est trop courant)
  const plays = [...(calls.get(cutSe)?.keys() ?? [])].filter((t) => Object.values(OFFSETS).every((d) => calls.get(cutSe + d)?.has(t)))
  if (plays.length !== 1) return found
  for (const [key, d] of Object.entries(OFFSETS)) found[key as keyof typeof OFFSETS] = cutSe + d
  return found
}

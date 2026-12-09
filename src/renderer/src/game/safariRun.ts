// Parc Safari côté carte : scripts de fin de la ROM (temps écoulé, « quitter ? », plus de balles).
import type { SafariData } from '@shared/safariData'
import type { ScriptIR } from '@shared/scriptIr'

export type SafariScript = keyof SafariData['scripts']

export interface SafariWarp {
  group: number
  map: number
  warpId: number
  x: number
  y: number
}

// setwarp du script « plus de balles en combat » (0x81BE5FA) : la ROM fait ce warp juste après (0x80A1122).
export function setwarpOf(ir: ScriptIR, entry: number): SafariWarp | null {
  const ins = ir.scripts[String(entry)]?.find((i) => i[0] === 'setwarp')
  if (!ins) return null
  const [, group, map, warpId, x, y] = ins as [string, number, number, number, number, number]
  return { group, map, warpId, x, y }
}

// Joue un script de fin du Safari (verrouillé par la carte) ; `warp` : warp demandé par setwarp.
export async function runSafariScript(
  which: SafariScript,
  play: (ir: ScriptIR, entry: number) => Promise<unknown>,
  lock: (fn: () => Promise<unknown>) => Promise<unknown>,
  warp: (w: SafariWarp) => Promise<void>
): Promise<void> {
  const { data } = await window.api.safariGet()
  if (!data) return
  const entry = data.scripts[which]
  await lock(async () => {
    await play(data.ir, entry)
    const w = which === 'outInBattle' ? setwarpOf(data.ir, entry) : null
    if (w) await warp(w)
  })
}

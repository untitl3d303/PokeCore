// Pose une fois le réglage « Combats » quand la ROM 3DS arrive (shared/ultraRom). Affichage seulement, jamais les règles.
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { ultraSync } from '@shared/ultraRom'
import { readUltra, writeUltra } from './n3ds/ultraFile'
import { ultraPresent } from './n3ds/ultraStore'
import { battleSetting, setBattleSetting } from './nds/dsStore'

async function apply(): Promise<void> {
  if (!GEN7_PLAYABLE) return
  const choice = await battleSetting()
  const before = readUltra().applied
  const next = ultraSync({ present: ultraPresent()?.id ?? null, applied: before, choice })
  if (next.choice) await setBattleSetting(next.choice)
  if (next.applied !== before) writeUltra({ ...readUltra(), applied: next.applied })
}

let queue: Promise<void> = Promise.resolve()
export const syncUltra = (): Promise<void> => (queue = queue.then(apply).catch((e) => console.error('ROM 3DS, réglage des combats :', e)))

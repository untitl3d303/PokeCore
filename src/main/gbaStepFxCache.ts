// Effets sous les pieds dans le cache : une image par objet d'effet et leurs séquences (stepfx.json).
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { StepFxMeta } from '@shared/stepFxRules'
import type { FieldFxFile } from './gbaFieldFx'

export async function writeStepFx(dir: string, fx: { meta: StepFxMeta; files: FieldFxFile[] }): Promise<void> {
  for (const file of fx.files) await writeFile(join(dir, file.name), file.data)
  await writeFile(join(dir, 'stepfx.json'), JSON.stringify(fx.meta))
}

// Cache absent ou ancien : null, on marche sans effets.
export async function readStepFx(dir: string): Promise<{ meta: StepFxMeta; images: Record<number, string> } | null> {
  try {
    const meta = JSON.parse(await readFile(join(dir, 'stepfx.json'), 'utf-8')) as StepFxMeta
    const images: Record<number, string> = {}
    for (const id of Object.keys(meta.sheets)) images[Number(id)] = `data:image/png;base64,${(await readFile(join(dir, `stepfx-${id}.png`))).toString('base64')}`
    return { meta, images }
  } catch {
    return null
  }
}

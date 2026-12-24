// Images des grandes scènes de Johto demandées par la fenêtre, selon la partie (heure, personnage).
import type { RadioOpen, RadioShowData } from '@shared/johtoRadio'
import type { PuzzleArt } from '@shared/johtoPuzzle'
import type { VoltorbArt, VoltorbTables } from '@shared/johtoVoltorb'
import type { JohtoSceneAsk, LegendArt, TrainShot, UnownHint } from '@shared/johtoScenes'
import { dayPart } from './nds/gen4/gen4Wild'
import { eyesArt, wavesArt } from './nds/hgss/johtoLegendRom'
import { johtoPuzzleArt } from './nds/hgss/johtoPuzzleRom'
import { johtoVoltorbArt } from './nds/hgss/johtoVoltorbRom'
import { johtoUnownHint } from './nds/hgss/johtoUnownRom'
import { johtoBoatShot } from './nds/hgss/johtoBoatRom'
import { johtoTrainShot } from './nds/hgss/johtoTrainRom'
import { johtoRadio } from './johtoRadio'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'

export async function johtoScene(ask: JohtoSceneAsk): Promise<RadioOpen | RadioShowData | TrainShot | LegendArt | PuzzleArt | UnownHint | { art: VoltorbArt; tables: VoltorbTables } | null> {
  const rom = isJohto() ? await platinumRom() : null
  if (!rom || !ask) return null
  try {
    if (ask.kind === 'radio') return johtoRadio(rom, await loadSave(), ask)
    if (ask.kind === 'puzzle') return johtoPuzzleArt(rom, ask.n)
    if (ask.kind === 'unown') return johtoUnownHint(rom, ask.n)
    if (ask.kind === 'voltorb') return johtoVoltorbArt(rom)
    if (ask.kind === 'eyes') return eyesArt(rom)
    if (ask.kind === 'waves') return wavesArt(rom)
    if (ask.kind !== 'train' && ask.kind !== 'boat') return null
    const night = dayPart(new Date().getHours()) === 'nuit'
    if (ask.kind === 'boat') return johtoBoatShot(rom, ask.way ? 1 : 0, night)
    const girl = (await loadSave()).intro?.gender === 1
    return johtoTrainShot(rom, ask.way ? 1 : 0, ask.shot, night, girl)
  } catch (e) {
    console.error('[johto] scène illisible :', e)
    return null
  }
}

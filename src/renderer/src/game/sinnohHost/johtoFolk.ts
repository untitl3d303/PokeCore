// Gens de Johto : objets, codes, concours, Pension, juge : côté fenêtre.
import type { ChatRequest } from '@shared/easyChat'
import { petFrame } from '@shared/johtoFollower'
import { spriteDepth, startElevation } from '@shared/elevation'
import { loadPet, PET_POSE_MS } from '../johtoFollower'
import type { HostDeps, HostPart } from './types'

const TILE = 16
const DS_FACING = { up: 0, down: 1, left: 2, right: 3 } as const
const YARD = [{ x: 8, y: 5 }, { x: 10, y: 9 }] // cases de l'enclos (supposé : décompilation)

// Les confiés de la Pension, posés dans l'enclos : la carte n'est souvent pas encore affichée quand le script le demande.
async function daycare(d: HostDeps): Promise<void> {
  const place = d.here()
  for (let i = 0; i < 250; i++) {
    const scene = d.scene()
    const now = d.here()
    if (scene?.isReady() && now && now.group === place?.group && now.index === place?.index) {
      for (const [k, spot] of YARD.entries()) {
        const code = await window.api.storyOp('johtodaycaremon', [k])
        const tag = `pension-${k}`
        scene.children.getByName(tag)?.destroy()
        if (!code) continue
        const pet = await loadPet(scene, { dex: code % 1000, form: Math.floor(code / 1000) % 100, female: !!(Math.floor(code / 100000) % 2), shiny: code >= 200000 })
        if (!pet || !scene.sys?.isActive()) continue
        const sprite = scene.add.sprite(spot.x * TILE + TILE / 2, spot.y * TILE + TILE, pet.key, petFrame('down', 0, PET_POSE_MS)).setOrigin(0.5, 1).setName(tag)
        sprite.setDepth(spriteDepth(sprite.y, startElevation(0)))
        let ms = 0
        scene.time.addEvent({ delay: PET_POSE_MS, loop: true, callback: () => sprite.active && sprite.setFrame(petFrame('down', (ms += PET_POSE_MS), PET_POSE_MS)) })
      }
      return
    }
    await new Promise((done) => setTimeout(done, 40))
  }
}

export const johtoFolkHost: HostPart = (op, args, d) => {
  switch (op) {
    case 'jofacing': {
      const dir = d.silent ? undefined : d.scene()?.objectFacing(args[0] as number)
      return dir ? DS_FACING[dir] : 0
    }
    case 'jodaycare':
      void daycare(d).catch((e) => console.error('Johto, Pension :', e))
      return 0
    case 'jochat': {
      const done = args[1] as (words: number[] | null) => void
      if (d.silent || !d.chat) return 0
      return d.chat(args[0] as ChatRequest).then((words) => (done(words), 0))
    }
  }
  return null
}

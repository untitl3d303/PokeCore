// Décor des combats DS : fonds (tuiles 8 bits + carte 512 x 256) et les deux plateformes, avec les couleurs
// du moment. Une archive qui n'a pas la forme attendue donne une erreur.
import type { NdsRom } from '../ndsRom'
import { archive, blit, canvas, cellImage, chars, drawScreen, fill, palette, readScreen, type Img } from './gen4UiGfx'
import { readZoneHeaders } from './gen4Maps'
import { BATTLE_BG, BATTLE_GROUND, PLATFORM, SCREEN, zoneBattleBg, type SceneChoice, type Side } from '../../../shared/gen4BattleScene'

const BG_MAP = 2
const BG_TILES = 3
const BG_PALETTES = 172
const PLATFORM_CELLS: Record<Side, number> = { player: 128, enemy: 131 }

const bgArc = (rom: NdsRom): Buffer[] => archive(rom, ['pl_batt_bg.narc'], 342, { [BG_MAP]: 'RCSN', [BG_PALETTES]: 'RLCN' })
const objArc = (rom: NdsRom): Buffer[] => archive(rom, ['pl_batt_obj.narc'], 343, {})

/** Fond entier (512 x 256) ; l'écran en montre le coin 256 x 192 une fois l'entrée finie. */
export function battleBackground(rom: NdsRom, bg: number, time: number = 0): Img {
  if (!BATTLE_BG[bg] || !(time >= 0 && time <= 2)) throw new Error(`fond de combat inconnu : ${bg}`)
  const arc = bgArc(rom)
  const pal = palette(arc[BG_PALETTES + bg * 3 + time])
  const out = canvas(512, 256)
  fill(out, 0, 0, 512, 256, pal)
  return drawScreen(out, readScreen(arc[BG_MAP]), { chars: chars(arc[BG_TILES + bg]), pal, eightBits: true }, 0, 0, 64, 32)
}

/** Rang d'un terrain dans l'archive des objets (palettes et images), par numéro de plateforme. */
const RANK = [2, 7, 0, 10, 4, 9, 5, 1, 3, 6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
const PONT = BATTLE_GROUND.indexOf('pont')
const MARAIS = BATTLE_GROUND.indexOf('marais')

export function platformFiles(ground: number, side: Side, time: number): { tiles: number; palette: number; cells: number } {
  // Le jeu donne au joueur sur le pont l'image de la flaque avec les couleurs du marais : les couleurs de l'eau y
  // manquent (taches noires). On prend le marais pour les deux plateformes.
  const rank = RANK[ground === PONT ? MARAIS : ground]
  const colors = rank
  const tiles = (rank === 0 ? 127 : 133 + (rank - 1) * 2) + (side === 'enemy' ? (rank === 0 ? 3 : 1) : 0)
  return { tiles, palette: 1 + colors * 3 + time, cells: PLATFORM_CELLS[side] }
}

/** Plateforme ; (x, y) = son coin par rapport au centre (PLATFORM). */
export function battlePlatform(rom: NdsRom, ground: number, side: Side, time: number = 0): Img & { x: number; y: number } {
  if (!BATTLE_GROUND[ground] || !(time >= 0 && time <= 2)) throw new Error(`plateforme inconnue : ${ground}`)
  const arc = objArc(rom)
  const f = platformFiles(ground, side, time)
  return cellImage(arc[f.cells], arc[f.tiles], palette(arc[f.palette]))
}

/** Le décor complet tel qu'à l'écran une fois les plateformes arrivées (256 x 192). */
export function battleBackdrop(rom: NdsRom, choice: SceneChoice): Img {
  const out = blit(canvas(SCREEN.width, SCREEN.height), battleBackground(rom, choice.bg, choice.time), 0, 0)
  for (const side of ['enemy', 'player'] as const) {
    const p = battlePlatform(rom, choice.ground, side, choice.time)
    blit(out, p, PLATFORM[side].x + p.x, PLATFORM[side].y + p.y)
  }
  return out
}

/** Zones dont le fond n'est pas la plaine du cas général, rangées par fond (nom interne des zones). */
export function sinnohBattleZones(rom: NdsRom): Partial<Record<(typeof BATTLE_BG)[number], { id: number; name: string }[]>> {
  const out: ReturnType<typeof sinnohBattleZones> = {}
  for (const z of readZoneHeaders(rom)) {
    const name = BATTLE_BG[zoneBattleBg(z.flags)]
    if (name && name !== 'plaine') (out[name] ??= []).push({ id: z.id, name: z.name })
  }
  return out
}

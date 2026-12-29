// Animation d'attaque DS prête à jouer dans la fenêtre : les fichiers de la ROM dont le script a besoin
// (scripts appelés, particules, fonds, animations de palette), relevés côté main en jouant le script une fois.
import { decodeEffectScript } from './script'
import { DsEffectVm, type VmBattle, type VmFiles } from './vm'
import { TARGET } from './vmPlace'

export interface DsAnimBundle {
  move: number
  battle: VmBattle // tel que joué au relevé (sans fonctions)
  scripts: Record<number, Uint8Array>
  particles: Record<number, Uint8Array>
  frames: number // durée trouvée au relevé
  bgs: Record<number, DsEffectBg> // fonds plein écran (commande 36)
  palAnims: Record<number, Uint8Array> // rangées et durées des animations de palette (commande 39)
  palColors: Record<number, Uint16Array> // leurs couleurs (fichier suivant)
  ses: Record<number, DsSe> // bruitages (commande 52), rendus en PCM côté main
}

/** Bruitage DS rendu : PCM stéréo 16 bits ; loop = séquence sans fin (rendu coupé, à arrêter). */
export interface DsSe {
  rate: number
  left: Int16Array
  right: Int16Array
  loop: boolean
}

/** Fond plein écran : pixels = indice de couleur (0xff transparent), couleurs RGB555 posées dès la palette 8. */
export interface DsEffectBg {
  w: number
  h: number
  px: Uint8Array
  colors: Uint16Array
}

/** Fichiers de la ROM DS en plus de ceux de la machine. */
export interface BundleExtra {
  bg: (n: number) => DsEffectBg | null
  palColors: (n: number) => Uint16Array | null
  se?: (id: number) => DsSe | null
}

/** Ce que la fenêtre demande pour jouer une attaque Blanc 2. */
export interface DsAnimRequest {
  move: number
  attacker: number // place DS (dsPos)
  defender: number
  present: number[]
  doubles: boolean
  shape?: 'triple' | 'rotation' // Blanc 2 : places 2-7
  critical?: boolean
  style?: import('../battleStyle').BattleStyle // combat montré avec le style d'un autre jeu
}

/** Place DS d'un monstre : 0 joueur / 1 adversaire en simple ; 2 J1, 3 A1, 4 J2, 5 A2 en double. */
export const dsPos = (side: 0 | 1, slot: 0 | 1 | 2, doubles: boolean): number => (doubles ? 2 + side + 2 * slot : side)

// Cible Showdown -> cible de l'attaque du jeu DS.
const BY_SHOWDOWN: Record<string, number> = {
  normal: TARGET.selected, any: TARGET.selected, adjacentAllyOrSelf: TARGET.userOrAlly, adjacentAlly: TARGET.ally,
  adjacentFoe: TARGET.foe, allAdjacent: TARGET.allAdjacent, allAdjacentFoes: TARGET.adjacentFoes, allyTeam: TARGET.userParty,
  allies: TARGET.userParty, self: TARGET.user, all: TARGET.field, randomNormal: TARGET.randomFoe, foeSide: TARGET.foeSide,
  allySide: TARGET.userSide, scripted: TARGET.depends
}
export const dsMoveTarget = (showdown: string | undefined): number => BY_SHOWDOWN[showdown ?? ''] ?? TARGET.selected

const MAX_FRAMES = 3000

/** Joue le script une fois avec des fichiers notés au passage ; null si l'attaque n'a pas de script. */
export function collectBundle(files: VmFiles, move: number, battle: VmBattle, extra?: BundleExtra): DsAnimBundle | null {
  const scripts: Record<number, Uint8Array> = {}
  const particles: Record<number, Uint8Array> = {}
  const palAnims: Record<number, Uint8Array> = {}
  const note =
    (load: (n: number) => Uint8Array | null, into: Record<number, Uint8Array>) =>
    (n: number): Uint8Array | null => {
      const b = load(n)
      if (b) into[n] = b
      return b
    }
  const palAnim = files.palAnim
  const vm = new DsEffectVm(
    { script: note(files.script, scripts), particles: note(files.particles, particles), palAnim: palAnim && note(palAnim, palAnims) },
    battle
  )
  if (!vm.start(move)) return null
  let frames = 0
  while (!vm.done && frames < MAX_FRAMES) vm.step(), frames++
  // fonds et palettes : relevés dans les scripts (toutes variantes), pas seulement le chemin joué
  const bgs: Record<number, DsEffectBg> = {}
  const palColors: Record<number, Uint16Array> = {}
  const ses: Record<number, DsSe> = {}
  if (extra)
    for (const b of Object.values(scripts)) {
      const variants = Math.max(1, b[0] | (b[1] << 8))
      for (let v = 0; v < variants; v++) {
        let code
        try {
          code = decodeEffectScript(b, v).code
        } catch {
          continue
        }
        for (const c of code) {
          if (c.op === 36 && !(c.args[0] in bgs)) {
            const bg = extra.bg(c.args[0])
            if (bg) bgs[c.args[0]] = bg
          }
          if (c.op === 52 && extra.se && !(c.args[0] in ses)) {
            const se = extra.se(c.args[0])
            if (se) ses[c.args[0]] = se
          }
          if (c.op === 39 && !(c.args[0] + 1 in palColors)) {
            const p = extra.palColors(c.args[0] + 1)
            if (p) palColors[c.args[0] + 1] = p
            if (!(c.args[0] in palAnims) && palAnim) note(palAnim, palAnims)(c.args[0])
          }
        }
      }
    }
  return { move, battle, scripts, particles, frames, bgs, palAnims, palColors, ses }
}

/** Fichiers d'un relevé, pour la machine qui joue l'animation dans la fenêtre. */
export const bundleFiles = (b: DsAnimBundle): VmFiles => ({
  script: (n) => b.scripts[n] ?? null,
  particles: (n) => b.particles[n] ?? null,
  palAnim: (n) => b.palAnims[n] ?? null
})

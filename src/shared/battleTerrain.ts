// Le même lieu de combat d'un jeu à l'autre, pour montrer un combat avec le décor d'un autre jeu. La clef commune est
// le numéro TERRAIN (Rouge Feu et Émeraude). Ces correspondances sont À NOUS : aucun jeu ne les donne.
import { TERRAIN } from './battleBg'
import { BATTLE_BG, BATTLE_GROUND, bgId, groundId, timeOfBg, type BattleBgName, type BattleGroundName, type SceneChoice } from './gen4BattleScene'

/** TERRAIN -> [fond, plateforme] de Platine et HeartGold. */
const GEN4: Record<number, [BattleBgName, BattleGroundName]> = {
  [TERRAIN.grass]: ['plaine', 'herbe'],
  [TERRAIN.longGrass]: ['foret', 'herbe'],
  [TERRAIN.sand]: ['plaine', 'sable'],
  [TERRAIN.underwater]: ['eau', 'eau'],
  [TERRAIN.water]: ['eau', 'eau'],
  [TERRAIN.pond]: ['plaine', 'flaque'],
  [TERRAIN.mountain]: ['montagne', 'montagne'],
  [TERRAIN.cave]: ['grotte1', 'grotte'],
  [TERRAIN.building]: ['interieur1', 'batiment'],
  [TERRAIN.plain]: ['plaine', 'chemin']
}

export function gen4SceneOf(terrain: number, hour: number): SceneChoice {
  const [bg, ground] = GEN4[terrain] ?? GEN4[TERRAIN.plain]
  return { bg: bgId(bg), ground: groundId(ground), time: timeOfBg(bgId(bg), hour) }
}

/** [type de lieu, sol] de Blanc 2 -> TERRAIN : le sol d'abord, puis le lieu (4 grotte, 7 montagne, 8 mer, 9 intérieur). */
export function terrainOfUnys(bg: number, ground: number, open: boolean): number {
  if (bg === 4) return TERRAIN.cave
  if (ground === 6) return TERRAIN.water
  if (ground === 0) return TERRAIN.grass
  if (ground === 5) return TERRAIN.longGrass
  if (ground === 8) return TERRAIN.sand
  if (ground === 9) return TERRAIN.pond
  if (bg === 7) return TERRAIN.mountain
  return !open || bg === 9 ? TERRAIN.building : TERRAIN.plain
}

/** noms connus des deux tables (contrôle des essais) */
export const gen4Names = (c: SceneChoice): [string, string] => [BATTLE_BG[c.bg], BATTLE_GROUND[c.ground]]

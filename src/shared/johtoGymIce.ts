// Arène d'Acajou : les blocs de glace posés sur la glace. Poussé, un bloc file tant que la case suivante est de la
// glace libre ; s'il en percute un autre, les deux restent soudés (plus rien ne les bouge jusqu'à la sortie).
export interface IceFloor {
  ice: (x: number, y: number) => boolean // case de glace sans mur ni personnage
  block: (x: number, y: number) => number | null // numéro du bloc posé là
}

export function slideIceBlock(x: number, y: number, dx: number, dy: number, floor: IceFloor): { x: number; y: number; hit: number | null } {
  for (;;) {
    const hit = floor.block(x + dx, y + dy)
    if (hit !== null || !floor.ice(x + dx, y + dy)) return { x, y, hit }
    x += dx
    y += dy
  }
}

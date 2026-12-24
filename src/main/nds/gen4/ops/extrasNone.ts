// Systèmes absents (concours, Poffins, photos, sceaux, accessoires, Souterrain, Parc de l'Amitié, réseau, Zone de Combat) :
// le script reçoit la réponse de quelqu'un qui n'a rien, finit proprement, ne donne et ne prend rien.

/** Commande -> [rang de l'argument qui reçoit la réponse, valeur] ; liste vide = rien à faire. */
export const NONE_ANSWERS: Record<number, [number, number][]> = {}

const nothing = (...cmds: number[]): void => cmds.forEach((c) => (NONE_ANSWERS[c] = []))
const answer = (value: number, ...pairs: [cmd: number, ...ranks: number[]][]): void =>
  pairs.forEach(([cmd, ...ranks]) => (NONE_ANSWERS[cmd] = [...(NONE_ANSWERS[cmd] ?? []), ...ranks.map((r): [number, number] => [r, value])]))

// Concours : ce que contestHall ne prend pas (liaison entre joueurs, effets d'écran, tenue, photos)
nothing(0xf8, 0xf9, 0x100, 0x113, 0x114, 0x116, 0x117, 0x130, 0xc6, 0x2b2, 0x316)
answer(0, [0x281, 2], [0xa6, 1])
// photos déguisées : aucune
answer(0, [0x12e, 1], [0x12f, 1])
answer(1, [0xa7, 1], [0xa8, 1])
// Poffins : pas de boîte (aucune place), pas de baies pour cuisiner
nothing(0x1d7)
answer(0xffff, [0x289, 0])
answer(0, [0x28a, 0], [0x307, 0])
answer(1, [0x1d8, 0])
// Souterrain : PC plein, rien à recevoir, compteurs à zéro
answer(0, [0x85, 2], [0x83, 2], [0x87, 2], [0x8f, 2], [0x286, 0], [0x287, 0], [0x288, 0], [0x293, 0], [0x24a, 0], [0x214, 0])
nothing(0x26f, 0x1ec)
// Parc de l'Amitié, Parc des Amis, villa
nothing(0x215, 0x253, 0x255, 0x338, 0x339, 0x2f0, 0x2f8, 0x2f9)
answer(0, [0x256, 1], [0x254, 0], [0x216, 0], [0x217, 0], [0x2df, 0], [0x2e1, 1], [0x2e0, 1], [0x30f, 1], [0x2fa, 0], [0x2fc, 0])
// réseau : personne en ligne
nothing(0x151, 0x153, 0x203, 0x205, 0x204, 0xa2, 0xa3, 0xa5, 0x1b3, 0x2b0, 0x2b1, 0x2bb, 0xf6, 0x12b, 0x2e2, 0x2e3)
answer(0, [0x207, 0], [0x2a4, 0], [0x2a3, 0], [0x323, 0], [0x2f6, 2], [0xb2, 1], [0xb3, 0], [0x2e4, 1, 2], [0x239, 0], [0x249, 0], [0x2aa, 0])
answer(1, [0xf2, 3], [0xf3, 3]) // connexion annulée
nothing(0x2ac, 0x156, 0x154)
answer(0, [0x155, 1], [0x29c, 1], [0x282, 0], [0x26e, 0], [0x336, 0])
// Zone de Combat : records et autres (les points sont dans ops/gen4FrontierOps)
nothing(0x2c8, 0x116)
answer(0, [0x2cc, 2])
answer(0xfffe, [0x2de, 2])
// télé : rien d'enregistré
nothing(0x263, 0x27c, 0x2b8, 0x30b, 0x30c, 0x30d)
// sauvegarde : la partie se garde toute seule
nothing(0x2c1, 0x2c2, 0x18d, 0x18e, 0x2d6, 0x18f)
answer(1, [0x2d7, 0])
answer(3, [0x12c, 0]) // sauvegarde rapide
answer(0, [0x30e, 0], [0x31d, 0], [0x1b4, 0], [0x1f7, 0])
answer(0, [0x23a, 0, 1])
// mots difficiles : plus aucun à apprendre
answer(0, [0x27f, 0])
answer(0xffff, [0x27d, 0])
// décor, animations et petits écrans sans suite ici
nothing(0x265, 0x2b6, 0x206, 0x27a, 0x1eb, 0x1ea, 0x250, 0x27b, 0x1ac, 0x20c, 0x258, 0x259, 0xaa, 0xb1, 0x300, 0x12a, 0x24b, 0x24c, 0x24d)

// Noms qui n'existent pas ici : rang de l'argument « emplacement » du texte
export const NONE_NAMES: Record<number, number> = {
  0xfd: 1, 0xfe: 1, 0xff: 1, 0x102: 0, 0x103: 0, 0x104: 0, 0x106: 0, 0xdf: 0, 0x33e: 0, 0xe0: 0, 0xe1: 0
}

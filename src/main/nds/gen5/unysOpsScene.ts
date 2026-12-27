// Commandes des grandes scènes : la courbe suivie par un personnage (343 à 346), la Ball lancée (526 à 529) et l'image
// d'un monstre montrée à l'écran (532). Et les cinématiques en plein écran (340), les séquences
// courtes par-dessus le terrain (411 par numéro, 557 par objet).
import { val, type Family } from './unysOpKit'

export const SCENE_DONE = new Set([340, 411, 557, 343, 344, 345, 346, 526, 527, 528, 529, 532])

export const unysSceneOps: Family = (c, x) => {
  const a = c.args.map(val)
  switch (c.id) {
    case 411: x.push(['u_cutin', a[0], 0]); return 'next' // séquence
    case 557: x.push(['u_cutin', a[0], 1]); return 'next' // objet montré
    case 340: x.push(['u_demo', a[0], a[1] ?? 0]); return 'next' // scène, choix
    case 343: x.push(['u_curveat', a[0]]); return 'next' // le personnage ; la base est la place du joueur
    case 345: { // la courbe, attendue jusqu'au bout (346 n'a plus rien à attendre)
      const frames = x.extra.curve(c.args[0])
      if (frames.length) x.push(['u_curve', ...frames])
      return 'next'
    }
    case 344: case 346: return 'next'
    case 526: x.push(['u_ball', 0, ...a.slice(0, 6)]); return 'next' // sorte, x, hauteur, z, arc, images
    case 527: x.push(['u_ball', 1, ...a.slice(0, 4), 0, 0]); return 'next'
    case 528: x.push(['u_ballwait', a[0], -1]); return 'next' // fin de l'ouverture
    case 529: x.push(['u_ballwait', a[0], a[0] ? 34 : 5]); return 'next' // image de l'ouverture attendue
    case 532: x.push(['u_monpic', a[0]], ['waitbuttonpress'], ['u_monpic', 0]); return 'next' // espèce (forme, sexe, chromatique à zéro)
  }
  return null
}

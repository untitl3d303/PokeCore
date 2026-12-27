// Coupe à Unys : les arbustes sont des habitants que la carte donne au script commun de Coupe.
// Le script fait tout (question, attaque, disparition) ; ceci sert à les reconnaître, pour l'écran Équipe.
import { UNYS_LOOK } from './unysLooks'

const TREE_MODEL = 108 // numéro d'apparence de l'arbuste
export const UNYS_CUT_LOOK = UNYS_LOOK + TREE_MODEL

/** Vrai si l'habitant devant le joueur est un arbuste à couper. */
export const isUnysCutTree = (o: { graphicsId: number } | undefined): boolean => o?.graphicsId === UNYS_CUT_LOOK

// Gardé sur le disque entre deux séances : le résultat des calculs d'un {#Mon} refait (préparation et textures
// agrandies). Lu et écrit par le processus principal ; le contenu est fait et relu par la fenêtre.

/**
 * À AUGMENTER dès que le résultat change : prepare, zones, feathers, geometry, leaves, legs ou nette (sharpen),
 * ou la forme du fichier (pack). Les dossiers des anciens numéros sont effacés.
 */
export const MONS3D_VERSION = 1

export const IPC_MONS3D = { get: 'mons3d:get', put: 'mons3d:put' } as const

/** ce qu'un modèle lu dit de lui pour être rangé : la ROM, et ce qui choisit ses données */
export interface DiskId {
  rom: string
  id: string
}

/** nom d'un fichier : lettres, chiffres et tirets seulement */
export const validKey = (key: unknown): key is string => typeof key === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(key)

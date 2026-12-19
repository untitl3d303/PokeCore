// Compteur augmenté à chaque reconstruction du cache : ce qui a été lu pendant la reconstruction (fichiers anciens) est relu après.
let gen = 0
export const cacheGen = (): number => gen
export function bumpCacheGen(): void {
  gen++
}

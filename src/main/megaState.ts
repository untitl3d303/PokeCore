// Les Méga-Évolutions sont-elles permises dans la partie ouverte ? Branché par saveStore, sans dépendance.
let provider: () => boolean = () => false
export function setMegaOn(f: () => boolean): void {
  provider = f
}
/** les trois conditions de la partie (le combat ajoute ses propres lieux interdits) */
export const megaOn = (): boolean => provider()

// Icône d'une créature pour les menus à la façon DS. Une forme propre à l'individu (lettre) passe par le canal commun,
// qui la connaît ; sinon l'icône DS si le canal existe.
type DsApi = { getDsMonIcon?: (dex: number) => Promise<string | null> }

export async function dsMonIconUrl(dex: number, form?: number): Promise<string | null> {
  if (form) return window.api.getMonIcon(dex, form)
  return (await (window.api as unknown as DsApi).getDsMonIcon?.(dex)) ?? window.api.getMonIcon(dex)
}

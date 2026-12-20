// Télévisions et trophées des bases secrètes : le texte vient de la ROM (script de case lu par main/gbaSbShow).
// Texte introuvable (vieille ROM illisible) : rien à afficher.
import { SB_API } from '@shared/secretBase'
import { SHOW_KINDS, type ShowKind } from '@shared/secretBaseFx'

export async function showText(k: ShowKind): Promise<string | null> {
  const r = await window.api.daycareSpecial(SB_API.show, SHOW_KINDS.indexOf(k), 0)
  return r?.str?.[0] || null
}

// Johto : la carte de la région arrive avant le Dex. Le script du guide de Ville Griotte la donne puis passe
// aussitôt la variable de la ville à 2 (elle ne redescend plus) : c'est ce qui dit « carte reçue ».
import { sinnohVar } from './sinnohFlags'

export const JOHTO_CITY_VAR = 0x4073

export function hasJohtoMapCard(region: string | undefined, vars: Record<number, number>): boolean {
  return region === 'johto' && (vars[sinnohVar(JOHTO_CITY_VAR)] ?? 0) >= 2
}

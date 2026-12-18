// Rangement du PC général : numéro de case (boîte après boîte) de chaque monstre.
// Ce n'est qu'un classement d'affichage : rien ne change dans les sauvegardes.
export type VaultLayout = Record<string, number>

// Garde les places connues ; les monstres nouveaux (ou en doublon de place) prennent les premières cases libres.
export function arrangeVault(uids: string[], saved: VaultLayout): VaultLayout {
  const out: VaultLayout = {}
  const used = new Set<number>()
  const rest: string[] = []
  for (const uid of uids) {
    const slot = saved[uid]
    if (Number.isInteger(slot) && slot >= 0 && !used.has(slot)) {
      out[uid] = slot
      used.add(slot)
    } else rest.push(uid)
  }
  let next = 0
  for (const uid of rest) {
    while (used.has(next)) next++
    out[uid] = next
    used.add(next)
  }
  return out
}

// Pose un monstre sur une case ; s'il y en avait un, les deux échangent leurs places.
export function moveInVault(layout: VaultLayout, uid: string, target: number): VaultLayout {
  const from = layout[uid]
  if (from === undefined || from === target) return layout
  const out = { ...layout, [uid]: target }
  const other = Object.keys(layout).find((k) => layout[k] === target)
  if (other) out[other] = from
  return out
}

// Range ces monstres (déjà triés) à la suite à partir de `start`, sans trou.
export function packVault(layout: VaultLayout, sorted: string[], start: number): VaultLayout {
  const out = { ...layout }
  sorted.forEach((uid, i) => (out[uid] = start + i))
  return out
}

// Première case libre à partir de `start`.
export function firstFreeSlot(layout: VaultLayout, start: number): number {
  const used = new Set(Object.values(layout))
  let i = start
  while (used.has(i)) i++
  return i
}

// Nombre de boîtes affichées : jusqu'à la dernière occupée, plus une vide.
export function vaultBoxCount(layout: VaultLayout, boxSize: number): number {
  const last = Math.max(-1, ...Object.values(layout))
  return Math.floor(last / boxSize) + 2
}

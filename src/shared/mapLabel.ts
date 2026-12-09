// Noms lisibles des cartes (« Labo du Prof. Chen », « Centre de soins de Jadielle »...), déduits du nom de section
// de la carte (lu dans la ROM de l'utilisateur) et de ce que contient la carte. Logique pure : les noms ne sont
// calculés qu'à partir du cache utilisateur, jamais stockés dans le dépôt.
import { tr } from './lang/tr'

export interface LabelMap {
  group: number
  index: number
  mapsec: number
  width: number
  height: number
  outdoor: boolean // a des connexions avec d'autres cartes (extérieur) ou est du groupe de l'extérieur
  warps: { group: number; index: number; x: number; y: number }[]
  hasMart: boolean // contient un script de boutique
  texts: string[] // textes des PNJ et panneaux
}

export interface HealSpot {
  group: number
  map: number
  x: number
  y: number
}

const key = (g: number, i: number): string => `${g}-${i}`
const de = (name: string): string => (/^[AEIOUÉÈÂ]/i.test(name) ? `d'${name}` : `de ${name}`) // français ; en anglais on écrit « <nom> monstre Center »

export function buildMapLabels(maps: LabelMap[], sections: Record<string, string>, heal: HealSpot[]): Record<string, string> {
  const byKey = new Map(maps.map((m) => [key(m.group, m.index), m]))
  const base = (m: LabelMap): string => sections[String(m.mapsec)] ?? tr(`Lieu ${m.mapsec}`, `Place ${m.mapsec}`)
  const kind = new Map<string, string>() // clé de carte -> libellé complet

  // Centres de soins : la porte posée juste au-dessus de la case de soin de l'extérieur mène au Centre.
  for (const h of heal) {
    const out = byKey.get(key(h.group, h.map))
    if (!out) continue
    const door = out.warps.find((w) => w.x === h.x && w.y >= h.y - 2 && w.y <= h.y - 1 && !byKey.get(key(w.group, w.index))?.outdoor)
    if (!door) continue
    const centre = byKey.get(key(door.group, door.index))
    if (!centre) continue
    const city = base(out)
    const isCentre = centre.texts.some((t) => /CENTRE\s+POK/i.test(t) && /bienvenue/i.test(t))
    const label = isCentre ? tr(`Centre {#Mon} ${de(city)}`, `${city} {#Mon} Center`) : tr('Maison du joueur', "Player's house")
    kind.set(key(centre.group, centre.index), label)
    for (const w of centre.warps) {
      const other = byKey.get(key(w.group, w.index))
      if (other && !other.outdoor && !kind.has(key(w.group, w.index)) && other.mapsec === centre.mapsec) kind.set(key(w.group, w.index), tr(`${label} (étage)`, `${label} (upstairs)`))
    }
  }
  // Labo du Prof. Chen : l'intérieur où son nom revient le plus souvent dans les textes (au moins 3 fois)
  const chen = (m: LabelMap): number => m.texts.filter((t) => /PROF\. CHEN/i.test(t)).length
  const lab = maps.filter((m) => !m.outdoor && chen(m) >= 3).sort((a, b) => chen(b) - chen(a))[0]
  for (const m of maps) {
    const k = key(m.group, m.index)
    if (m.outdoor || kind.has(k)) continue
    const city = base(m)
    const all = m.texts.join('\n')
    if (m === lab) kind.set(k, tr('Labo du Prof. Chen', "Prof. Oak's Lab"))
    else if (m.hasMart) kind.set(k, tr(`Boutique ${de(city)}`, `${city} Mart`))
    else if (/Arène/i.test(all) && /Badge/i.test(all)) kind.set(k, tr(`Arène ${de(city)}`, `${city} Gym`))
  }

  // Les autres : le nom de section seul ; les maisons des villes prennent « Maison », les doublons sont numérotés.
  const townNames = new Set(maps.filter((m) => m.outdoor).map(base).filter((n) => !/^(Route|Chenal)\b/i.test(n)))
  const raw = new Map<string, string>()
  for (const m of maps) {
    const k = key(m.group, m.index)
    const fixed = kind.get(k)
    if (fixed) raw.set(k, fixed)
    else if (m.outdoor) raw.set(k, base(m))
    else raw.set(k, townNames.has(base(m)) ? tr(`Maison ${de(base(m))}`, `${base(m)} house`) : base(m))
  }
  const counts = new Map<string, number>()
  for (const v of raw.values()) counts.set(v, (counts.get(v) ?? 0) + 1)
  const seen = new Map<string, number>()
  const out: Record<string, string> = {}
  for (const m of maps) {
    const k = key(m.group, m.index)
    const v = raw.get(k) as string
    const n = (seen.get(v) ?? 0) + 1
    seen.set(v, n)
    out[k] = (counts.get(v) as number) > 1 ? `${v} (${m.outdoor ? tr('extérieur', 'outside') : n})` : v
  }
  return out
}

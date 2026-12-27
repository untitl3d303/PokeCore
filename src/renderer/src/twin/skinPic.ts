// Vrais skins de la ROM pour le lanceur 2J scindé : petite image d'un joueur, et les héros des jeux comme skins tout prêts.
import { useEffect, useState } from 'react'
import { nearest } from '@shared/skin/nearest'
import { HEROES, SKIN_REGIONS, type Skin, type SkinRegion, type Skins } from '@shared/skin/skins'
import { fits, render, TOP, type Wardrobe } from '@shared/skin/wardrobe'
import { loadWardrobes, viewUrl } from '../game/avatarTexture'

export type Wardrobes = Partial<Record<SkinRegion, Wardrobe>>

export function useWardrobes(): Wardrobes | null {
  const [all, setAll] = useState<Wardrobes | null>(null) // null = lecture des ROM en cours
  useEffect(() => {
    let alive = true
    loadWardrobes().then((w) => alive && setAll(w), () => alive && setAll({}))
    return () => {
      alive = false
    }
  }, [])
  return all
}

const images = new Map<string, string>()
/** Image de face ; sans skin choisi : le héros du premier jeu présent. null = aucune ROM à skins. */
export function skinImage(skins: Skins | null, all: Wardrobes | null): string | null {
  const here = SKIN_REGIONS.filter((r) => all?.[r])
  const r = here.find((x) => x === skins?.model) ?? here.find((x) => skins?.own[x]) ?? here[0]
  if (!r) return null
  const w = all![r]!, own = skins?.own[r]
  const s: Skin = own && fits(w, own) ? own : [HEROES[r][0], HEROES[r][0], 0, 0]
  const key = `${r}/${s.join()}`
  let url = images.get(key)
  if (!url) images.set(key, (url = viewUrl(render(w, s), TOP(r))))
  return url
}

export function readySkins(all: Wardrobes | null): Skins[] {
  const here = SKIN_REGIONS.filter((r) => all?.[r])
  return here.flatMap((model) =>
    HEROES[model].map((id): Skins => {
      const s: Skin = [id, id, 0, 0]
      return { model, custom: [], rank: {}, own: Object.fromEntries(here.map((r) => [r, r === model ? s : nearest(model, s, r, 0)])) }
    })
  )
}
export const sameSkins = (a: Skins | null, b: Skins | null): boolean => !!a && !!b && a.model === b.model && a.own[a.model]?.join() === b.own[b.model]?.join()

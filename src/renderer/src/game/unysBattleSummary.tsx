// Fiche Résumé et Capacités d'un monstre pendant le combat : l'écran de fiche de Blanc 2 (celui de l'Équipe), avec les
// PV, le statut et les PP du combat.
import { useEffect, useState } from 'react'
import type { PartyMember } from '@shared/battle'
import type { TeamMonView } from '@shared/team'
import type { MonAnims } from '@shared/monAnim'
import { tr } from '@shared/lang/tr'
import { UNYS_SHEET_BUTTONS, UNYS_SHEET_PAGES, UNYS_SHEET_SPRITE, UNYS_SHEET_TABS, unysSheetScene } from '@shared/unysSheet'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import { isBackKey } from './controls'
import { menuDirection } from './menuNav'
import { sheetLabels, sheetMon } from './unysTeam'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

export default function UnysBattleSummary({ kit, member, start, onClose }: { kit: UnysSkinKit; member: PartyMember; start: number; onClose: () => void }) {
  const [mon, setMon] = useState<TeamMonView | null>(null)
  const [sprite, setSprite] = useState<{ src: string; anim?: MonAnims } | null>(null)
  const [page, setPage] = useState(start)
  const [move, setMove] = useState(0)
  useEffect(() => {
    let alive = true
    void window.api.getTeam().then((team) => {
      const same = team.filter((t) => t.dex === member.dexNum)
      const found = same.find((t) => t.name === member.name) ?? same[0]
      if (!alive) return
      if (!found) return onClose()
      setMon(found)
      void window.api.getBattleSprites(found.dex, Boolean(found.shiny), { female: found.gender === 'F', form: found.form }).then((s) => alive && s.front && setSprite({ src: s.front, anim: s.anim }))
    }, () => alive && onClose())
    return () => {
      alive = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const turn = (by: number): void => setPage((p) => (p + by + UNYS_SHEET_PAGES) % UNYS_SHEET_PAGES)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopImmediatePropagation()
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) onClose()
      else if (dir === 'left' || dir === 'right') turn(dir === 'left' ? -1 : 1)
      else if (dir && page === 3 && mon) setMove((m) => (m + (dir === 'up' ? mon.moves.length - 1 : 1)) % mon.moves.length)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  if (!mon) return null
  const view = sheetMon(kit, mon, { name: mon.name, level: member.level, hp: member.hp, max: member.maxHp, gender: member.gender ?? '', status: member.status === 'tox' ? 'psn' : member.status })
  // les PV, le niveau et les PP sont ceux du combat
  view.level = member.level
  view.hp = member.hp
  view.stats = view.stats.map((s, i) => (i === 0 ? [s[0], `${member.hp}/${member.maxHp}`, s[2]] : s))
  view.moves = view.moves.map((m, i) => ({ ...m, pp: member.moves?.[i]?.pp ?? m.pp }))
  const scene = unysSheetScene(kit, view, page, sheetLabels(), move, null)
  const b = UNYS_SHEET_BUTTONS
  const button = (x: number, w: number) => ({ x, y: 168, w, h: 24 })
  // zones : 4 attaques, 2 onglets, (monstre précédent et suivant : pas en combat), fermer, retour
  const clicks = [...[0, 1, 2, 3].map((i) => () => mon.moves[i] && setMove(i)), () => setPage(0), () => setPage(page === 0 ? 1 : (page % (UNYS_SHEET_PAGES - 1)) + 1), onClose, onClose]
  const boxes = [...scene.boxes, button(UNYS_SHEET_TABS[0], 40), button(UNYS_SHEET_TABS[1], 40), button(b.close, 24), button(b.back, 24)]
  return (
    <div data-menu-lock className="fixed inset-0 z-[92]">
      <UnysView
        scene={{ img: scene.img, boxes }}
        labels={['1', '2', '3', '4', tr('Renseignements', 'Info'), tr('Capacités', 'Skills'), tr('Fermer', 'Close'), tr('Retour', 'Back')]}
        onPick={(i) => clicks[i]?.()}
        onClose={onClose}
        overlay={sprite ? { ...UNYS_SHEET_SPRITE, node: <MonFrontOnce anim={sprite.anim} src={sprite.src} alt={mon.species} className="h-full w-full" /> } : undefined}
      />
    </div>
  )
}

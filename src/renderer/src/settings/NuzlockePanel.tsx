import { tr } from '@shared/lang/tr'
import { cleanNuzlocke, type NuzlockeRules } from '@shared/nuzlocke'

// Sous-menu du Nuzlocke : règles de base + règles optionnelles + Soul Link (coop). Mêmes règles pour tout le salon.
interface Props {
  value: NuzlockeRules
  onChange: (r: NuzlockeRules) => void
  readOnly: boolean
  coop: boolean // Soul Link : seulement en coop
}

type BoolKey = { [K in keyof NuzlockeRules]: NuzlockeRules[K] extends boolean ? K : never }[keyof NuzlockeRules]
type NumKey = 'dupesLimit' | 'ballLimit' | 'revives'

const base = (): [BoolKey, string, string][] => [
  ['deathOnKo', tr('K.O. = mort', 'K.O. = death'), tr('Un {#Mon} K.O. est mort : il quitte l’équipe pour toujours.', 'A fainted {#Mon} is dead: it leaves the team forever.')],
  ['firstEncounter', tr('1re rencontre par zone', '1st encounter per area'), tr('Seul le premier {#Mon} sauvage de chaque zone peut être capturé.', 'Only the first wild {#Mon} of each area can be caught.')],
  ['afterBalls', tr('Après les {#Ball}s', 'After getting {#Ball}s'), tr('Les zones ne comptent qu’une fois que tu as des {#Ball}s.', 'Areas only count once you have {#Ball}s.')],
  ['nicknames', tr('Surnoms', 'Nicknames'), tr('Un surnom est demandé à chaque capture.', 'A nickname is asked for each catch.')],
]

const optional = (): [BoolKey, string, string][] => [
  ['keepDeadInPc', tr('Cimetière au PC', 'PC graveyard'), tr('Les morts vont au PC (jamais retirables) au lieu d’être relâchés.', 'Dead {#Mon} go to the PC (can never be withdrawn) instead of being released.')],
  ['wipeIsGameOver', tr('Équipe K.O. = perdu', 'Team wipe = game over'), tr('Si toute l’équipe meurt, la partie est perdue (sinon : retirer un {#Mon} du PC).', 'If the whole team dies, the run is lost (otherwise: take a {#Mon} from the PC).')],
  ['shinyClause', tr('Clause Shiny', 'Shiny clause'), tr('Un Shiny peut toujours être capturé, même si la zone est prise.', 'A Shiny can always be caught, even if the area is used up.')],
  ['dupesClause', tr('Clause des doublons', 'Dupes clause'), tr('Une espèce (ou famille) déjà capturée ne compte pas : la zone reste libre.', 'A species (or family) already caught does not count: the area stays free.')],
  ['pinwheelClause', tr('Sous-zones', 'Sub-areas'), tr('Chaque carte compte comme une zone séparée.', 'Each map counts as a separate area.')],
  ['hmException', tr('Exception CS', 'HM exception'), tr('Dans une zone prise, un {#Mon} qui apprend une CS peut être capturé, mais il ne combat jamais.', 'In a used-up area, a {#Mon} that learns an HM can be caught, but it never battles.')],
  ['setMode', tr('Mode Set', 'Set mode'), tr('Pas de « changer de {#Mon} ? » quand le dresseur envoie le suivant.', 'No “switch {#Mon}?” prompt when the Trainer sends out the next one.')],
  ['noHealItems', tr('Pas d’objets de soin', 'No healing items'), tr('Potions, Rappels, soins de statut interdits.', 'Potions, Revives and status heals are forbidden.')],
  ['noCenters', tr('Pas de Centres', 'No Centers'), tr('Les infirmières ne soignent plus (soins par objets seulement).', 'Nurses no longer heal (healing items only).')],
  ['noRepel', tr('Pas de Repousse', 'No Repel'), tr('Repousses interdits.', 'Repels are forbidden.')],
  ['noMasterBall', tr('Pas de Master Ball', 'No Master Ball'), tr('La Master Ball ne peut pas être lancée.', 'The Master Ball cannot be thrown.')],
  ['noLegendaries', tr('Pas de légendaires', 'No legendaries'), tr('Légendaires ni capturables ni utilisables en combat.', 'Legendaries can be neither caught nor used in battle.')],
  ['noExpShare', tr('Pas de Multi Exp', 'No Exp. Share'), tr('La Multi Exp n’a plus d’effet.', 'The Exp. Share has no effect any more.')],
  ['noHeldItems', tr('Pas d’objets tenus', 'No held items'), tr('On ne peut plus donner d’objet à tenir.', 'Items can no longer be given to hold.')],
  ['noEvolution', tr('Pas d’évolution', 'No evolution'), tr('Aucun {#Mon} n’évolue.', 'No {#Mon} evolves.')],
  ['noFly', tr('Pas de Vol', 'No Fly'), tr('La CS Vol ne marche pas sur la carte.', 'The Fly HM does not work on the map.')],
  ['releaseStarter', tr('Relâcher le starter', 'Release the starter'), tr('Après la 1re capture sauvage, ton premier {#Mon} est relâché.', 'After the 1st wild catch, your first {#Mon} is released.')],
  ['notepadClause', tr('Jamais de PC', 'Never the PC'), tr('Capture interdite quand l’équipe est pleine.', 'Catching is forbidden when the team is full.')],
  ['rareCandies', tr('Mode Super Bonbon', 'Rare Candy mode'), tr('999 Super Bonbons dans le Sac dès le début (ils respectent le niveau maximum s’il est coché).', '999 Rare Candies in the Bag from the start (they respect the level cap if it is on).')],
  ['monotype', tr('Une seule espèce', 'One species only'), tr('La 1re espèce capturée (et sa famille) est la seule capturable ensuite.', 'The 1st species caught (and its family) is the only one catchable afterwards.')],
]

const numbers = (): [NumKey, string, string, number][] => [
  ['dupesLimit', tr('Doublons par zone', 'Dupes per area'), tr('0 = sans limite (clause des doublons).', '0 = no limit (dupes clause).'), 20],
  ['ballLimit', tr('{#Ball}s achetables', '{#Ball}s purchasable'), tr('0 = sans limite.', '0 = no limit.'), 999],
  ['revives', tr('Secondes chances', 'Second chances'), tr('Ressusciter un mort au PC (0 à 3).', 'Revive a dead {#Mon} at the PC (0 to 3).'), 3],
]

export default function NuzlockePanel({ value: r, onChange, readOnly, coop }: Props) {
  const put = (p: Partial<NuzlockeRules>): void => {
    if (!readOnly) onChange(cleanNuzlocke({ ...r, ...p }))
  }
  const Chk = ([k, label, help]: [BoolKey, string, string]) => (
    <label key={k} title={help} className={`flex items-center gap-2 text-sm ${readOnly ? 'opacity-70' : 'cursor-pointer'}`}>
      <input type="checkbox" tabIndex={-1} disabled={readOnly} checked={r[k]} onChange={(e) => put({ [k]: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
      {label}
    </label>
  )
  return (
    <div className="grid gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-3 md:grid-cols-2">
      <Box title={tr('Règles de base', 'Basic rules')}>{base().map(Chk)}</Box>
      <Box title={tr('Nombres', 'Numbers')}>
        {numbers().map(([k, label, help, max]) => (
          <label key={k} title={help} className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={0}
              max={max}
              tabIndex={-1}
              disabled={readOnly}
              value={r[k]}
              onChange={(e) => put({ [k]: Number(e.target.value) })}
              className="w-20 rounded-lg bg-slate-800 px-2 py-0.5 text-slate-100"
            />
            {label}
          </label>
        ))}
        <p className="text-xs text-slate-400">{tr('Passe la souris sur une règle pour son explication.', 'Hover a rule to see its explanation.')}</p>
      </Box>
      <Box title="Soul Link" wide>
        <label title={coop ? '' : tr('Seulement en coop', 'Co-op only')} className={`flex items-center gap-2 text-sm ${readOnly || !coop ? 'opacity-70' : 'cursor-pointer'}`}>
          <input type="checkbox" tabIndex={-1} disabled={readOnly || !coop} checked={r.soulLink && coop} onChange={(e) => put({ soulLink: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
          {tr('Soul Link (coop)', 'Soul Link (co-op)')}
        </label>
        <p className="text-xs text-slate-400">
          {tr(
            'Une aventure à plusieurs : les {#Mon} capturés dans une même zone sont liés. Si l’un meurt, l’autre aussi ; si l’un va au PC, l’autre aussi ; et ainsi de suite.',
            'An adventure together: {#Mon} caught in the same area are linked. If one dies, so does the other; if one goes to the PC, so does the other; and so on.'
          )}
        </p>
        <p className="text-xs text-slate-400">
          {tr(
            'Toutes les règles du Nuzlocke s’appliquent. Une capture hors règle de zone (Shiny, exception CS, doublon) n’est liée à rien. Zone ratée chez un ami : ta capture liée meurt.',
            'All Nuzlocke rules apply. A catch outside the area rule (Shiny, HM exception, dupe) is linked to nothing. Area failed by a friend: your linked catch dies.'
          )}
        </p>
      </Box>
      <Box title={tr('Règles optionnelles', 'Optional rules')} wide>
        <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">{optional().map(Chk)}</div>
      </Box>
    </div>
  )
}

function Box({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className={`flex flex-col gap-1 rounded-xl border border-slate-700 px-3 pb-2 pt-1 ${wide ? 'md:col-span-2' : ''}`}>
      <legend className="px-1 text-sm font-semibold text-slate-200">{title}</legend>
      {children}
    </fieldset>
  )
}

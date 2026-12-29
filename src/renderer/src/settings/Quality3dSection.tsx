// Réglage unique du rendu 3D d'Ultra-Soleil : terrains refaits (par défaut) ou rendu de la console.
import { tr } from '@shared/lang/tr'
import { useQuality3d } from './quality3d'
import { Chips, Row, Section } from './Section'

export default function Quality3dSection() {
  const [quality, setQuality] = useQuality3d()
  return (
    <Section title={tr('Combats en 3D', '3D battles')}>
      <Row label={tr('Terrains', 'Battlefields')} help={tr('Amélioré : terrains refaits, image plus nette. Console : comme sur la 3DS. S’applique au prochain combat.', 'Enhanced: remade battlefields, sharper picture. Console: as on the 3DS. Applies to the next battle.')}>
        <Chips value={quality} onPick={setQuality} options={[['enhanced', tr('Amélioré', 'Enhanced')], ['console', 'Console']]} />
      </Row>
    </Section>
  )
}

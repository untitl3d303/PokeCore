// Scripts de Johto : tel air passe-t-il à la radio en ce moment ? (Ronflex veut la Pokéflûte.)
import { RADIO_MUSICS } from '@shared/johtoRadio'
import { radioMusic } from '../johtoRadioState'
import type { HostPart } from './types'

export const johtoRadioHost: HostPart = (op, args) => {
  if (op !== 'joradio') return null
  const wanted = RADIO_MUSICS[Number(args[0])]
  return Promise.resolve(wanted && radioMusic() === wanted ? 1 : 0)
}

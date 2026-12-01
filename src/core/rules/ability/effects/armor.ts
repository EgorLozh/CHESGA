import type { Color } from '../../chess/types'
import type { EffectHandler } from '../types'

export const ARMOR_TYPE = 'armor'

export interface ArmorPayload {
  owner: Color
  left: number
}

export const armorHandler: EffectHandler = {
  typeId: ARMOR_TYPE,
  view: { overlay: 'armor' },
  stack: 'replace',
}

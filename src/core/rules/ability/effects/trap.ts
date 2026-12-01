import type { Color } from '../../chess/types'
import type { EffectHandler } from '../types'

export const TRAP_TYPE = 'trap'

export interface TrapPayload {
  owner: Color
}

export const trapHandler: EffectHandler = {
  typeId: TRAP_TYPE,
  view: { overlay: 'trap' },
  stack: 'reject',
}

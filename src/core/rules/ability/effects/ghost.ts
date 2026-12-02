import type { EffectHandler } from '../types'

export const GHOST_TYPE = 'ghost'

export const ghostHandler: EffectHandler = {
  typeId: GHOST_TYPE,
  view: { overlay: 'ghost' },
  stack: 'replace',
  polarity: 'buff',
  interceptRemoval: 'lastBreath',
}

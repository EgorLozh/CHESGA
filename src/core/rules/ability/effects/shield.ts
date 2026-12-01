import type { EffectHandler } from '../types'

export const SHIELD_TYPE = 'shield'

export const shieldHandler: EffectHandler = {
  typeId: SHIELD_TYPE,
  view: { overlay: 'shield' },
  stack: 'replace',
  resolveCapture(targetEffects) {
    if (targetEffects.some((e) => e.typeId === SHIELD_TYPE)) return 'knockback'
    return null
  },
}

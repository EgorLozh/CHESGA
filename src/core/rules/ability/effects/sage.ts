import type { EffectHandler } from '../types'

export const SAGE_TYPE = 'sage'

export const sageHandler: EffectHandler = {
  typeId: SAGE_TYPE,
  view: { overlay: 'sage' },
  stack: 'replace',
  polarity: 'buff',
  captureEnergyBonus(effects) {
    return effects.some((e) => e.typeId === SAGE_TYPE) ? 1 : 0
  },
}
import type { Color } from '../../chess/types'
import type { EffectHandler } from '../types'

export const FIREBALL_TYPE = 'fireball'

export interface FireballPayload {
  caster: Color
}

export const fireballHandler: EffectHandler = {
  typeId: FIREBALL_TYPE,
  view: { overlay: 'fireball' },
  stack: 'replace',
  polarity: 'terrain',
  tickOn: 'nonCaster',
  onExpire: 'killOccupant',
  onTurnEnd(effect) {
    if (effect.remainingTurns === undefined) return null
    const next = effect.remainingTurns - 1
    if (next <= 0) return null
    return { ...effect, remainingTurns: next }
  },
}

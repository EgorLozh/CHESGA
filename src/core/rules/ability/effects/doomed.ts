import { DOOM_TURNS as DOOM_TURNS_CONFIG } from '../config'
import type { EffectHandler } from '../types'

export const DOOM_TYPE = 'doomed'
export const DOOM_TURNS = DOOM_TURNS_CONFIG

export const doomedHandler: EffectHandler = {
  typeId: DOOM_TYPE,
  view: { overlay: 'doomed' },
  stack: 'replace',
  polarity: 'debuff',
  dispellable: true,
  tickOn: 'pieceOwner',
  onExpire: 'killOccupant',
  onTurnEnd(effect) {
    if (effect.remainingTurns === undefined) return null
    const next = effect.remainingTurns - 1
    if (next <= 0) return null
    return { ...effect, remainingTurns: next }
  },
}

import type { EffectHandler } from '../types'

export const FREEZE_TYPE = 'freeze'

export const freezeHandler: EffectHandler = {
  typeId: FREEZE_TYPE,
  view: { overlay: 'freeze' },
  stack: 'refresh',
  polarity: 'debuff',
  dispellable: true,
  filterMoves(_from, effects, moves) {
    if (effects.some((e) => e.typeId === FREEZE_TYPE)) return []
    return moves
  },
  onTurnEnd(effect) {
    if (effect.remainingTurns === undefined) return null
    const next = effect.remainingTurns - 1
    if (next <= 0) return null
    return { ...effect, remainingTurns: next }
  },
}

import { ABILITY_COSTS } from '../config'
import { isFriendly } from '../pieceOps'
import { hasDispellable, removeDispellable } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createHealPlugin(handlers: EffectHandler[]): AbilityPlugin {
  return {
    id: 'heal',
    cost: ABILITY_COSTS.heal,
    arity: 1,
    view: {
      title: 'Исцеление',
      description: 'Снимает негативные эффекты со своей фигуры. Метку огня на клетке не гасит.',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return (
        sq !== undefined &&
        isFriendly(state, side, sq) &&
        hasDispellable(state, sq, handlers)
      )
    },
    execute(state, _side, target) {
      return removeDispellable(state, target.squares[0], handlers)
    },
  }
}

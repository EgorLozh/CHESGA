import { ABILITY_COSTS } from '../config'
import { SAGE_TYPE, sageHandler } from '../effects/sage'
import { isFriendly } from '../pieceOps'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createSagePlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler = handlers.find((h) => h.typeId === SAGE_TYPE) ?? sageHandler

  return {
    id: 'sage',
    cost: ABILITY_COSTS.sage,
    arity: 1,
    view: {
      title: 'Мудрец',
      description:
        'Когда эта фигура берёт другую в шахматном ходе, вы получаете на 1 энергию больше.',
      overlay: 'sage',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return sq !== undefined && isFriendly(state, side, sq)
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        { typeId: SAGE_TYPE, migrateWithPiece: true },
        handler,
      )
    },
  }
}
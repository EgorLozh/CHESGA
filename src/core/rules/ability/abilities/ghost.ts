import { ABILITY_COSTS } from '../config'
import { GHOST_TYPE, ghostHandler } from '../effects/ghost'
import { isFriendly } from '../pieceOps'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createGhostPlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler = handlers.find((h) => h.typeId === GHOST_TYPE) ?? ghostHandler

  return {
    id: 'ghost',
    cost: ABILITY_COSTS.ghost,
    arity: 1,
    view: {
      title: 'Призрак',
      description:
        'Даже если фигуру заберут, она успевает сделать ещё один ход, затем исчезает.',
      overlay: 'ghost',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return sq !== undefined && isFriendly(state, side, sq)
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        { typeId: GHOST_TYPE, migrateWithPiece: true },
        handler,
      )
    },
  }
}

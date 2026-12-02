import { ABILITY_COSTS, FIREBALL_TURNS } from '../config'
import { FIREBALL_TYPE, fireballHandler } from '../effects/fireball'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createFireballPlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler =
    handlers.find((h) => h.typeId === FIREBALL_TYPE) ?? fireballHandler

  return {
    id: 'fireball',
    cost: ABILITY_COSTS.fireball,
    arity: 1,
    view: {
      title: 'Огненный шар',
      description:
        'Метка на любой клетке. Через два хода противника стоящая там фигура умирает. Уйти с клетки — спастись.',
      overlay: 'fireball',
    },
    canPlay(_state, _side, target) {
      return target.squares[0] !== undefined
    },
    execute(state, side, target) {
      return addEffect(
        state,
        target.squares[0],
        {
          typeId: FIREBALL_TYPE,
          remainingTurns: FIREBALL_TURNS,
          migrateWithPiece: false,
          payload: { caster: side },
        },
        handler,
      )
    },
  }
}

import { ABILITY_COSTS } from '../config'
import { CURSE_TYPE, curseHandler } from '../effects/curse'
import { isFriendly } from '../pieceOps'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createCursePlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler = handlers.find((h) => h.typeId === CURSE_TYPE) ?? curseHandler

  return {
    id: 'curse',
    cost: ABILITY_COSTS.curse,
    arity: 1,
    view: {
      title: 'Проклятие',
      description:
        'На свою фигуру. Кто её возьмёт, умрёт в конце своего следующего хода. Исцеление снимает метку смерти.',
      overlay: 'curse',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      return sq !== undefined && isFriendly(state, side, sq)
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        { typeId: CURSE_TYPE, migrateWithPiece: true },
        handler,
      )
    },
  }
}

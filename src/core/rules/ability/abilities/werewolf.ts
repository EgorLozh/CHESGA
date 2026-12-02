import { pieceType } from '../../chess/types'
import { ABILITY_COSTS, WEREWOLF_TURNS } from '../config'
import { WEREWOLF_TYPE, werewolfHandler } from '../effects/werewolf'
import { isFriendly } from '../pieceOps'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'
import { SHAPESHIFT_TYPES } from '../types'

export function createWerewolfPlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler =
    handlers.find((h) => h.typeId === WEREWOLF_TYPE) ?? werewolfHandler

  return {
    id: 'werewolf',
    cost: ABILITY_COSTS.werewolf,
    arity: 1,
    picksPieceType: true,
    view: {
      title: 'Оборотень',
      description:
        'На один ход своя фигура ходит по правилам другого выбранного типа. Короля менять нельзя.',
      overlay: 'werewolf',
    },
    canPlay(state, side, target) {
      const sq = target.squares[0]
      const asType = target.pieceType
      if (sq === undefined || !asType || !isFriendly(state, side, sq)) {
        return false
      }
      if (!SHAPESHIFT_TYPES.includes(asType)) return false
      const piece = state.chess.board[sq]
      if (!piece || pieceType(piece) === 'k') return false
      return pieceType(piece) !== asType
    },
    execute(state, _side, target) {
      return addEffect(
        state,
        target.squares[0],
        {
          typeId: WEREWOLF_TYPE,
          remainingTurns: WEREWOLF_TURNS,
          migrateWithPiece: true,
          payload: { asType: target.pieceType },
        },
        handler,
      )
    },
  }
}

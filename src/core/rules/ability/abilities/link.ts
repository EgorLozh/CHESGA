import { pieceType } from '../../chess/types'
import { ABILITY_COSTS } from '../config'
import { LINK_TYPE, linkHandler, type LinkPayload } from '../effects/link'
import { hasArmor, isEnemy } from '../pieceOps'
import { addEffect } from '../state'
import type { AbilityPlugin, EffectHandler } from '../types'

export function createLinkPlugin(handlers: EffectHandler[]): AbilityPlugin {
  const handler = handlers.find((h) => h.typeId === LINK_TYPE) ?? linkHandler

  return {
    id: 'link',
    cost: ABILITY_COSTS.link,
    arity: 2,
    view: {
      title: 'Связь',
      description:
        'Выберите две одинаковые фигуры противника. Когда одну берут, вторая снимается с доски.',
      overlay: 'link',
    },
    canPlay(state, side, target) {
      const [a, b] = target.squares
      if (a === undefined || b === undefined || a === b) return false
      if (!isEnemy(state, side, a) || !isEnemy(state, side, b)) return false
      if (hasArmor(state, a) || hasArmor(state, b)) return false
      const pa = state.chess.board[a]
      const pb = state.chess.board[b]
      if (!pa || !pb) return false
      if (pieceType(pa) === 'k' || pieceType(pb) === 'k') return false
      return pieceType(pa) === pieceType(pb)
    },
    execute(state, _side, target) {
      const [a, b] = target.squares
      let next = addEffect(
        state,
        a,
        {
          typeId: LINK_TYPE,
          migrateWithPiece: true,
          payload: { partner: b } satisfies LinkPayload,
        },
        handler,
      )
      next = addEffect(
        next,
        b,
        {
          typeId: LINK_TYPE,
          migrateWithPiece: true,
          payload: { partner: a } satisfies LinkPayload,
        },
        handler,
      )
      return next
    },
  }
}

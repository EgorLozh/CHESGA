import type { OccupancyQuery } from '../../chessCore/occupancy'
import { bindDefaultOccupancy } from '../../chessCore/occupancy'
import type { ChessMove, Color, Square } from '../../chess/types'
import { effectsAt } from '../state'
import type { AbilityChessState, CaptureOutcome, EffectHandler } from '../types'

export function occupancyFromEffects(
  state: AbilityChessState,
  handlers: EffectHandler[],
): OccupancyQuery {
  const base = bindDefaultOccupancy(state.chess)
  const byType = new Map(handlers.map((h) => [h.typeId, h]))
  return {
    blocksTraversal(square) {
      const effects = effectsAt(state, square)
      for (const e of effects) {
        const h = byType.get(e.typeId)
        if (h?.occupancy?.blocksTraversal?.(square, effects)) return true
      }
      return base.blocksTraversal(square)
    },
    land(square, color) {
      const effects = effectsAt(state, square)
      for (const e of effects) {
        const h = byType.get(e.typeId)
        if (h?.occupancy?.blocksLanding?.(square, effects)) {
          return { allowed: false, capture: null }
        }
      }
      return base.land(square, color)
    },
  }
}

export function filterMovesThroughEffects(
  from: Square,
  moves: ChessMove[],
  state: AbilityChessState,
  handlers: EffectHandler[],
): ChessMove[] {
  const effects = effectsAt(state, from)
  let current = moves
  for (const h of handlers) {
    if (h.filterMoves) current = h.filterMoves(from, effects, current)
  }
  return current
}

export function resolveCapture(
  targetEffects: AbilityChessState['effectsBySquare'][Square],
  handlers: EffectHandler[],
): CaptureOutcome {
  const list = targetEffects ?? []
  for (const h of handlers) {
    const outcome = h.resolveCapture?.(list)
    if (outcome) return outcome
  }
  return 'removeAndEnter'
}

export function tickEffectsForSide(
  state: AbilityChessState,
  side: Color,
  handlers: EffectHandler[],
): AbilityChessState {
  const byType = new Map(handlers.map((h) => [h.typeId, h]))
  const next: AbilityChessState['effectsBySquare'] = {}
  for (const key of Object.keys(state.effectsBySquare)) {
    const sq = Number(key) as Square
    const piece = state.chess.board[sq]
    const list = state.effectsBySquare[sq] ?? []
    const ticked: typeof list = []
    for (const effect of list) {
      if (effect.migrateWithPiece && !piece) continue
      const owner = piece ? piece[0] : null
      if (effect.migrateWithPiece && owner !== side) {
        ticked.push(effect)
        continue
      }
      const handler = byType.get(effect.typeId)
      if (handler?.onTurnEnd && owner === side) {
        const kept = handler.onTurnEnd(effect)
        if (kept) ticked.push(kept)
      } else {
        ticked.push(effect)
      }
    }
    if (ticked.length > 0) next[sq] = ticked
  }
  return { ...state, effectsBySquare: next }
}

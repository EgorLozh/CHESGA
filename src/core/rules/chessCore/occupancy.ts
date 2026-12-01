import type { ChessState, Color, Piece, Square } from '../chess/types'
import { pieceColor } from '../chess/types'

/** Query the board geometry layer — pieces plus any extra blockers. */
export interface OccupancyQuery {
  /** Sliding / pawn-double-step cannot pass through this square. */
  blocksTraversal(square: Square): boolean
  /** Whether a piece of `color` may occupy `square`. */
  land(
    square: Square,
    color: Color,
  ): { allowed: boolean; capture: Piece | null }
}

export function bindDefaultOccupancy(state: ChessState): OccupancyQuery {
  return {
    blocksTraversal(square) {
      return state.board[square] !== null
    },
    land(square, color) {
      const p = state.board[square]
      if (!p) return { allowed: true, capture: null }
      if (pieceColor(p) !== color) return { allowed: true, capture: p }
      return { allowed: false, capture: null }
    },
  }
}

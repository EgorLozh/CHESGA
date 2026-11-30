import type { GameRules, GameStatus } from '../../types'
import { isInCheck } from './attack'
import { parseFen } from './fen'
import { applyMove, generateLegalMoves } from './moves'
import type { ChessMove, ChessState } from './types'

export class ChessRules implements GameRules<ChessState, ChessMove> {
  initialState(): ChessState {
    return parseFen()
  }

  legalMoves(state: ChessState): ChessMove[] {
    return generateLegalMoves(state)
  }

  apply(state: ChessState, move: ChessMove): ChessState {
    return applyMove(state, move)
  }

  sideToMove(state: ChessState): string {
    return state.turn
  }

  status(state: ChessState): GameStatus {
    const legal = generateLegalMoves(state)
    const inCheck = isInCheck(state, state.turn)

    if (legal.length === 0) {
      if (inCheck) {
        return {
          kind: 'won',
          winner: state.turn === 'w' ? 'b' : 'w',
          reason: 'checkmate',
        }
      }
      return { kind: 'draw', reason: 'stalemate' }
    }

    if (state.halfmove >= 100) {
      return { kind: 'draw', reason: 'fifty-move' }
    }

    return {
      kind: 'playing',
      reason: inCheck ? 'check' : undefined,
    }
  }
}

export const chessRules = new ChessRules()

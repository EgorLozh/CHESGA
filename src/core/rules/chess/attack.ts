import {
  bindDefaultOccupancy,
  type OccupancyQuery,
} from '../chessCore/occupancy'
import type { ChessState, Color, Piece, Square } from './types'
import { pieceColor, pieceType, squareFile, squareRank } from './types'

const KNIGHT_DELTAS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
]

const KING_DELTAS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]

const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

const ROOK_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

function onBoard(file: number, rank: number): boolean {
  return file >= 0 && file < 8 && rank >= 0 && rank < 8
}

export function findKing(state: ChessState, color: Color): Square | null {
  const target: Piece = color === 'w' ? 'wk' : 'bk'
  for (let i = 0; i < 64; i++) {
    if (state.board[i] === target) return i
  }
  return null
}

/** True if `sq` is attacked by `byColor`. */
export function isSquareAttacked(
  state: ChessState,
  sq: Square,
  byColor: Color,
  occupancy: OccupancyQuery = bindDefaultOccupancy(state),
): boolean {
  const tf = squareFile(sq)
  const tr = squareRank(sq)

  // Pawns
  const pawnDir = byColor === 'w' ? 1 : -1
  for (const df of [-1, 1]) {
    const f = tf + df
    const r = tr - pawnDir
    if (onBoard(f, r)) {
      const p = state.board[r * 8 + f]
      if (p && pieceColor(p) === byColor && pieceType(p) === 'p') return true
    }
  }

  // Knights
  for (const [df, dr] of KNIGHT_DELTAS) {
    const f = tf + df
    const r = tr + dr
    if (onBoard(f, r)) {
      const p = state.board[r * 8 + f]
      if (p && pieceColor(p) === byColor && pieceType(p) === 'n') return true
    }
  }

  // King
  for (const [df, dr] of KING_DELTAS) {
    const f = tf + df
    const r = tr + dr
    if (onBoard(f, r)) {
      const p = state.board[r * 8 + f]
      if (p && pieceColor(p) === byColor && pieceType(p) === 'k') return true
    }
  }

  // Bishops / queens
  for (const [df, dr] of BISHOP_DIRS) {
    let f = tf + df
    let r = tr + dr
    while (onBoard(f, r)) {
      const idx = r * 8 + f
      const p = state.board[idx]
      if (!p) {
        if (occupancy.blocksTraversal(idx)) break
        f += df
        r += dr
        continue
      }
      if (pieceColor(p) === byColor) {
        const t = pieceType(p)
        if (t === 'b' || t === 'q') return true
      }
      break
    }
  }

  // Rooks / queens
  for (const [df, dr] of ROOK_DIRS) {
    let f = tf + df
    let r = tr + dr
    while (onBoard(f, r)) {
      const idx = r * 8 + f
      const p = state.board[idx]
      if (!p) {
        if (occupancy.blocksTraversal(idx)) break
        f += df
        r += dr
        continue
      }
      if (pieceColor(p) === byColor) {
        const t = pieceType(p)
        if (t === 'r' || t === 'q') return true
      }
      break
    }
  }

  return false
}

export function isInCheck(
  state: ChessState,
  color: Color,
  occupancy: OccupancyQuery = bindDefaultOccupancy(state),
): boolean {
  const king = findKing(state, color)
  if (king === null) return false
  return isSquareAttacked(
    state,
    king,
    color === 'w' ? 'b' : 'w',
    occupancy,
  )
}

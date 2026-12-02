import {
  bindDefaultOccupancy,
  type OccupancyQuery,
} from '../chessCore/occupancy'
import type { LegalMovePolicy } from '../chessCore/policies'
import { isInCheck, isSquareAttacked } from './attack'
import type { ChessMove, ChessState, Color, Piece, PieceType, Square } from './types'
import {
  makeSquare,
  opposite,
  pieceColor,
  pieceType,
  squareFile,
  squareRank,
} from './types'

export type { OccupancyQuery }
export type { LegalMovePolicy }

export function cloneChessState(state: ChessState): ChessState {
  return {
    board: state.board.slice(),
    turn: state.turn,
    castling: { ...state.castling },
    epSquare: state.epSquare,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
  }
}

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

function addPawnMoves(
  state: ChessState,
  from: Square,
  color: Color,
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const file = squareFile(from)
  const rank = squareRank(from)
  const dir = color === 'w' ? 1 : -1
  const startRank = color === 'w' ? 1 : 6
  const promoRank = color === 'w' ? 7 : 0
  const promos: PieceType[] = ['q', 'r', 'b', 'n']

  const pushPromoOrMove = (to: Square, capture: Piece | null, isEp = false) => {
    if (squareRank(to) === promoRank) {
      for (const promotion of promos) {
        moves.push({ from, to, promotion, capture, isEnPassant: isEp })
      }
    } else {
      moves.push({ from, to, capture, isEnPassant: isEp })
    }
  }

  // Single push
  const oneR = rank + dir
  if (onBoard(file, oneR)) {
    const to = makeSquare(file, oneR)
    const land = occupancy.land(to, color)
    if (land.allowed && !land.capture) {
      pushPromoOrMove(to, null)
      // Double push
      if (rank === startRank) {
        const twoR = rank + 2 * dir
        const two = makeSquare(file, twoR)
        if (!occupancy.blocksTraversal(to)) {
          const landTwo = occupancy.land(two, color)
          if (landTwo.allowed && !landTwo.capture) {
            moves.push({ from, to: two, capture: null })
          }
        }
      }
    }
  }

  // Captures
  for (const df of [-1, 1]) {
    const f = file + df
    const r = rank + dir
    if (!onBoard(f, r)) continue
    const to = makeSquare(f, r)
    const land = occupancy.land(to, color)
    if (land.allowed && land.capture) {
      pushPromoOrMove(to, land.capture)
    }
    // En passant
    if (state.epSquare === to) {
      const epLand = occupancy.land(to, color)
      if (epLand.allowed) {
        const capturedSq = makeSquare(f, rank)
        const captured = state.board[capturedSq]
        pushPromoOrMove(to, captured ?? null, true)
      }
    }
  }
}

function addSlideMoves(
  state: ChessState,
  from: Square,
  color: Color,
  dirs: number[][],
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const file = squareFile(from)
  const rank = squareRank(from)
  for (const [df, dr] of dirs) {
    let f = file + df
    let r = rank + dr
    while (onBoard(f, r)) {
      const to = makeSquare(f, r)
      const land = occupancy.land(to, color)
      const occupied = state.board[to] !== null

      if (!occupied) {
        if (land.allowed) {
          moves.push({ from, to, capture: null })
        }
        if (occupancy.blocksTraversal(to) || !land.allowed) break
      } else {
        if (land.allowed && land.capture) {
          moves.push({ from, to, capture: land.capture })
        }
        break
      }
      f += df
      r += dr
    }
  }
}

function addKnightMoves(
  _state: ChessState,
  from: Square,
  color: Color,
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const file = squareFile(from)
  const rank = squareRank(from)
  for (const [df, dr] of KNIGHT_DELTAS) {
    const f = file + df
    const r = rank + dr
    if (!onBoard(f, r)) continue
    const to = makeSquare(f, r)
    const land = occupancy.land(to, color)
    if (land.allowed) {
      moves.push({ from, to, capture: land.capture })
    }
  }
}

function isVacantForCastle(
  occupancy: OccupancyQuery,
  sq: Square,
  color: Color,
): boolean {
  if (occupancy.blocksTraversal(sq)) return false
  const land = occupancy.land(sq, color)
  return land.allowed && !land.capture
}

/** Pseudo-legal moves for a square as if it held `type` of `state.turn`'s color. No castling. */
export function addMovesAsType(
  state: ChessState,
  from: Square,
  type: PieceType,
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const color = state.turn
  switch (type) {
    case 'p':
      addPawnMoves(state, from, color, occupancy, moves)
      break
    case 'n':
      addKnightMoves(state, from, color, occupancy, moves)
      break
    case 'b':
      addSlideMoves(state, from, color, BISHOP_DIRS, occupancy, moves)
      break
    case 'r':
      addSlideMoves(state, from, color, ROOK_DIRS, occupancy, moves)
      break
    case 'q':
      addSlideMoves(state, from, color, BISHOP_DIRS, occupancy, moves)
      addSlideMoves(state, from, color, ROOK_DIRS, occupancy, moves)
      break
    case 'k':
      addKingSteps(state, from, color, occupancy, moves)
      break
  }
}

function addKingSteps(
  _state: ChessState,
  from: Square,
  color: Color,
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const file = squareFile(from)
  const rank = squareRank(from)
  for (const [df, dr] of KING_DELTAS) {
    const f = file + df
    const r = rank + dr
    if (!onBoard(f, r)) continue
    const to = makeSquare(f, r)
    const land = occupancy.land(to, color)
    if (land.allowed) {
      moves.push({ from, to, capture: land.capture })
    }
  }
}

function addKingMoves(
  state: ChessState,
  from: Square,
  color: Color,
  occupancy: OccupancyQuery,
  moves: ChessMove[],
): void {
  const file = squareFile(from)
  const rank = squareRank(from)
  for (const [df, dr] of KING_DELTAS) {
    const f = file + df
    const r = rank + dr
    if (!onBoard(f, r)) continue
    const to = makeSquare(f, r)
    const land = occupancy.land(to, color)
    if (land.allowed) {
      moves.push({ from, to, capture: land.capture })
    }
  }

  // Castling
  if (isInCheck(state, color, occupancy)) return
  const enemy = opposite(color)
  const backRank = color === 'w' ? 0 : 7
  if (rank !== backRank || file !== 4) return

  const rights = state.castling
  const canKing = color === 'w' ? rights.wK : rights.bK
  const canQueen = color === 'w' ? rights.wQ : rights.bQ

  if (canKing) {
    const f1 = makeSquare(5, backRank)
    const f2 = makeSquare(6, backRank)
    if (
      isVacantForCastle(occupancy, f1, color) &&
      isVacantForCastle(occupancy, f2, color) &&
      !isSquareAttacked(state, f1, enemy, occupancy) &&
      !isSquareAttacked(state, f2, enemy, occupancy)
    ) {
      moves.push({ from, to: f2, capture: null, isCastle: true })
    }
  }

  if (canQueen) {
    const f1 = makeSquare(3, backRank)
    const f2 = makeSquare(2, backRank)
    const f3 = makeSquare(1, backRank)
    if (
      isVacantForCastle(occupancy, f1, color) &&
      isVacantForCastle(occupancy, f2, color) &&
      isVacantForCastle(occupancy, f3, color) &&
      !isSquareAttacked(state, f1, enemy, occupancy) &&
      !isSquareAttacked(state, f2, enemy, occupancy)
    ) {
      moves.push({ from, to: f2, capture: null, isCastle: true })
    }
  }
}

export interface GenerateMovesOptions {
  occupancy?: OccupancyQuery
  policy?: LegalMovePolicy
  /** Drop all moves originating from these squares (e.g. freeze). */
  filterFrom?: (from: Square, moves: ChessMove[]) => ChessMove[]
}

/** Pseudo-legal moves (may leave king in check). */
export function generatePseudoLegalMoves(
  state: ChessState,
  occupancy: OccupancyQuery = bindDefaultOccupancy(state),
): ChessMove[] {
  const moves: ChessMove[] = []
  const color = state.turn

  for (let from = 0; from < 64; from++) {
    const piece = state.board[from]
    if (!piece || pieceColor(piece) !== color) continue
    const type = pieceType(piece)

    switch (type) {
      case 'p':
        addPawnMoves(state, from, color, occupancy, moves)
        break
      case 'n':
        addKnightMoves(state, from, color, occupancy, moves)
        break
      case 'b':
        addSlideMoves(state, from, color, BISHOP_DIRS, occupancy, moves)
        break
      case 'r':
        addSlideMoves(state, from, color, ROOK_DIRS, occupancy, moves)
        break
      case 'q':
        addSlideMoves(state, from, color, BISHOP_DIRS, occupancy, moves)
        addSlideMoves(state, from, color, ROOK_DIRS, occupancy, moves)
        break
      case 'k':
        addKingMoves(state, from, color, occupancy, moves)
        break
    }
  }

  return moves
}

export function applyMove(state: ChessState, move: ChessMove): ChessState {
  const next = cloneChessState(state)
  const piece = next.board[move.from]
  if (!piece) return next

  const color = pieceColor(piece)
  const type = pieceType(piece)

  next.board[move.from] = null

  // En passant capture
  if (move.isEnPassant) {
    const capRank = squareRank(move.from)
    const capSq = makeSquare(squareFile(move.to), capRank)
    next.board[capSq] = null
  }

  // Castling rook move
  if (move.isCastle) {
    const rank = squareRank(move.from)
    if (squareFile(move.to) === 6) {
      // king side
      next.board[makeSquare(7, rank)] = null
      next.board[makeSquare(5, rank)] = (color + 'r') as Piece
    } else {
      // queen side
      next.board[makeSquare(0, rank)] = null
      next.board[makeSquare(3, rank)] = (color + 'r') as Piece
    }
  }

  const placed: Piece = move.promotion
    ? ((color + move.promotion) as Piece)
    : piece
  next.board[move.to] = placed

  // Castling rights
  if (type === 'k') {
    if (color === 'w') {
      next.castling.wK = false
      next.castling.wQ = false
    } else {
      next.castling.bK = false
      next.castling.bQ = false
    }
  }
  if (type === 'r') {
    if (color === 'w') {
      if (move.from === 0) next.castling.wQ = false
      if (move.from === 7) next.castling.wK = false
    } else {
      if (move.from === 56) next.castling.bQ = false
      if (move.from === 63) next.castling.bK = false
    }
  }
  // Rook captured on corner
  if (move.to === 0) next.castling.wQ = false
  if (move.to === 7) next.castling.wK = false
  if (move.to === 56) next.castling.bQ = false
  if (move.to === 63) next.castling.bK = false

  // En passant target
  if (type === 'p' && Math.abs(squareRank(move.to) - squareRank(move.from)) === 2) {
    next.epSquare = makeSquare(
      squareFile(move.from),
      (squareRank(move.from) + squareRank(move.to)) >> 1,
    )
  } else {
    next.epSquare = null
  }

  // Halfmove / fullmove
  const wasCapture = Boolean(move.capture) || Boolean(move.isEnPassant)
  if (type === 'p' || wasCapture) next.halfmove = 0
  else next.halfmove++

  if (color === 'b') next.fullmove++
  next.turn = opposite(color)

  return next
}

export function generateLegalMoves(
  state: ChessState,
  options?: GenerateMovesOptions,
): ChessMove[] {
  const occupancy = options?.occupancy ?? bindDefaultOccupancy(state)
  const policy = options?.policy ?? 'classic'
  let pseudo = generatePseudoLegalMoves(state, occupancy)
  if (options?.filterFrom) {
    const grouped = new Map<Square, ChessMove[]>()
    for (const m of pseudo) {
      const list = grouped.get(m.from) ?? []
      list.push(m)
      grouped.set(m.from, list)
    }
    pseudo = []
    for (const [from, list] of grouped) {
      pseudo.push(...options.filterFrom(from, list))
    }
  }
  if (policy === 'king-capture') return pseudo

  const color = state.turn
  const legal: ChessMove[] = []
  for (const move of pseudo) {
    const next = applyMove(state, move)
    if (!isInCheck(next, color, bindDefaultOccupancy(next))) {
      legal.push(move)
    }
  }
  return legal
}

/** Captures only — used by quiescence search. */
export function generateCaptureMoves(state: ChessState): ChessMove[] {
  return generateLegalMoves(state).filter(
    (m) => m.capture || m.isEnPassant || m.promotion,
  )
}

export function movesEqual(a: ChessMove, b: ChessMove): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion ?? undefined) === (b.promotion ?? undefined)
  )
}

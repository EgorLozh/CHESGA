export type Color = 'w' | 'b'
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type Piece = `${Color}${PieceType}`

/** Square index 0–63, a1 = 0, h1 = 7, a8 = 56, h8 = 63. */
export type Square = number

export interface CastlingRights {
  wK: boolean
  wQ: boolean
  bK: boolean
  bQ: boolean
}

export interface ChessState {
  board: (Piece | null)[]
  turn: Color
  castling: CastlingRights
  /** En passant target square, or null. */
  epSquare: Square | null
  halfmove: number
  fullmove: number
}

export interface ChessMove {
  from: Square
  to: Square
  /** Present when a pawn promotes. */
  promotion?: PieceType
  /** Internal flags filled by apply / move gen. */
  capture?: Piece | null
  isCastle?: boolean
  isEnPassant?: boolean
}

export const FILES = 'abcdefgh'
export const RANKS = '12345678'

export function squareFile(sq: Square): number {
  return sq & 7
}

export function squareRank(sq: Square): number {
  return sq >> 3
}

export function makeSquare(file: number, rank: number): Square {
  return rank * 8 + file
}

export function squareToAlgebraic(sq: Square): string {
  return FILES[squareFile(sq)] + RANKS[squareRank(sq)]
}

export function algebraicToSquare(alg: string): Square {
  const file = FILES.indexOf(alg[0])
  const rank = RANKS.indexOf(alg[1])
  return makeSquare(file, rank)
}

export function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

export function pieceColor(piece: Piece): Color {
  return piece[0] as Color
}

export function pieceType(piece: Piece): PieceType {
  return piece[1] as PieceType
}

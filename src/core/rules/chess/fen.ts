import type { CastlingRights, ChessState, Color, Piece } from './types'
import { algebraicToSquare } from './types'

export const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function parsePiece(ch: string): Piece {
  const map: Record<string, Piece> = {
    P: 'wp',
    N: 'wn',
    B: 'wb',
    R: 'wr',
    Q: 'wq',
    K: 'wk',
    p: 'bp',
    n: 'bn',
    b: 'bb',
    r: 'br',
    q: 'bq',
    k: 'bk',
  }
  const piece = map[ch]
  if (!piece) throw new Error(`Invalid piece: ${ch}`)
  return piece
}

export function parseFen(fen: string = START_FEN): ChessState {
  const parts = fen.trim().split(/\s+/)
  const [placement, turn, castling, ep, half, full] = parts

  const board: (Piece | null)[] = Array(64).fill(null)
  const ranks = placement.split('/')
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r]
    let file = 0
    // FEN ranks go 8→1; our index rank 7 is rank 8
    const boardRank = 7 - r
    for (const ch of rankStr) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch)
      } else {
        board[boardRank * 8 + file] = parsePiece(ch)
        file++
      }
    }
  }

  const castlingRights: CastlingRights = {
    wK: castling.includes('K'),
    wQ: castling.includes('Q'),
    bK: castling.includes('k'),
    bQ: castling.includes('q'),
  }

  return {
    board,
    turn: turn as Color,
    castling: castlingRights,
    epSquare: ep === '-' ? null : algebraicToSquare(ep),
    halfmove: Number(half ?? 0),
    fullmove: Number(full ?? 1),
  }
}

export function pieceToFenChar(piece: Piece): string {
  const type = piece[1]
  const upper = type.toUpperCase()
  return piece[0] === 'w' ? upper : type
}

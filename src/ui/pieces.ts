import type { Piece, PieceType } from '@/core/rules/chess'

const WHITE: Record<PieceType, string> = {
  p: '/assets/White Pieces/spr_pawn_white.png',
  n: '/assets/White Pieces/spr_knight_white.png',
  b: '/assets/White Pieces/spr_bishop_white.png',
  r: '/assets/White Pieces/spr_tower_white.png',
  q: '/assets/White Pieces/spr_queen_white.png',
  k: '/assets/White Pieces/spr_king_white.png',
}

const BLACK: Record<PieceType, string> = {
  p: '/assets/Black Pieces/spr_pawn_black.png',
  n: '/assets/Black Pieces/spr_knight_black.png',
  b: '/assets/Black Pieces/spr_bishop_black.png',
  r: '/assets/Black Pieces/spr_tower_black.png',
  q: '/assets/Black Pieces/spr_queen_black.png',
  k: '/assets/Black Pieces/spr_king_black.png',
}

export function pieceSrc(piece: Piece): string {
  const color = piece[0]
  const type = piece[1] as PieceType
  return color === 'w' ? WHITE[type] : BLACK[type]
}

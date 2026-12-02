import type { Piece, PieceType } from '../chess/types'
import { pieceType } from '../chess/types'
import { ENERGY_BY_CAPTURE, ENERGY_CAP, ENERGY_PER_MOVE } from './config'

export function grantMoveEnergy(
  current: number,
  captured: Piece | null,
  cap = ENERGY_CAP,
): number {
  let next = current + ENERGY_PER_MOVE
  if (captured) next = grantCaptureEnergy(next, captured, cap)
  return Math.min(cap, next)
}

/** Piece value only, without the per-move grant. Used when a trap takes a piece. */
export function grantCaptureEnergy(
  current: number,
  captured: Piece,
  cap = ENERGY_CAP,
  extra = 0,
): number {
  const t = pieceType(captured) as PieceType
  return Math.min(cap, current + (ENERGY_BY_CAPTURE[t] ?? 0) + extra)
}

import type { Color, Square } from '../../chess/types'
import { pieceColor, pieceType } from '../../chess/types'
import { effectsAt } from '../state'
import type { AbilityChessState, Specification, TargetContext } from '../types'

export function and(...specs: Specification[]): Specification {
  return {
    matches(ctx) {
      return specs.every((s) => s.matches(ctx))
    },
  }
}

export function not(spec: Specification): Specification {
  return {
    matches(ctx) {
      return !spec.matches(ctx)
    },
  }
}

export const emptySquare: Specification = {
  matches(ctx) {
    return ctx.state.chess.board[ctx.square] === null
  },
}

export const friendlyPiece: Specification = {
  matches(ctx) {
    const p = ctx.state.chess.board[ctx.square]
    return Boolean(p && pieceColor(p) === ctx.side)
  },
}

export const enemyPiece: Specification = {
  matches(ctx) {
    const p = ctx.state.chess.board[ctx.square]
    return Boolean(p && pieceColor(p) !== ctx.side)
  },
}

export const notKing: Specification = {
  matches(ctx) {
    const p = ctx.state.chess.board[ctx.square]
    return !p || pieceType(p) !== 'k'
  },
}

export function hasEffect(typeId: string): Specification {
  return {
    matches(ctx) {
      return effectsAt(ctx.state, ctx.square).some((e) => e.typeId === typeId)
    },
  }
}

export function lacksEffect(typeId: string): Specification {
  return not(hasEffect(typeId))
}

export function matchingSquares(
  spec: Specification,
  state: AbilityChessState,
  side: Color,
): Square[] {
  const out: Square[] = []
  for (let sq = 0; sq < 64; sq++) {
    if (spec.matches({ state, side, square: sq })) out.push(sq)
  }
  return out
}

export function makeCtx(
  state: AbilityChessState,
  side: Color,
  square: Square,
): TargetContext {
  return { state, side, square }
}

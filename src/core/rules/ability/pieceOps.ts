import type { ChessState, Color, Piece, Square } from '../chess/types'
import {
  makeSquare,
  opposite,
  pieceColor,
  pieceType,
  squareFile,
  squareRank,
} from '../chess/types'
import { ARMOR_TYPE, type ArmorPayload } from './effects/armor'
import { CLONE_TYPE, type ClonePayload } from './effects/clone'
import { TRAP_TYPE, type TrapPayload } from './effects/trap'
import { WALL_TYPE } from './effects/wall'
import { grantCaptureEnergy } from './EnergyService'
import {
  cloneAbilityState,
  effectsAt,
  hasEffectType,
  migrateEffects,
} from './state'
import type { AbilityChessState } from './types'

export function onBoard(file: number, rank: number): boolean {
  return file >= 0 && file < 8 && rank >= 0 && rank < 8
}

export function hasArmor(state: AbilityChessState, sq: Square): boolean {
  return hasEffectType(state, sq, ARMOR_TYPE)
}

export function hasWall(state: AbilityChessState, sq: Square): boolean {
  return hasEffectType(state, sq, WALL_TYPE)
}

export function hasTrap(state: AbilityChessState, sq: Square): boolean {
  return hasEffectType(state, sq, TRAP_TYPE)
}

export function isFriendly(
  state: AbilityChessState,
  side: Color,
  sq: Square,
): boolean {
  const piece = state.chess.board[sq]
  return Boolean(piece && pieceColor(piece) === side)
}

export function isEnemy(
  state: AbilityChessState,
  side: Color,
  sq: Square,
): boolean {
  const piece = state.chess.board[sq]
  return Boolean(piece && pieceColor(piece) !== side)
}

export function emptyLanding(state: AbilityChessState, sq: Square): boolean {
  return state.chess.board[sq] === null && !hasWall(state, sq)
}

function clearCastling(chess: ChessState, piece: Piece, from: Square, to: Square) {
  const color = pieceColor(piece)
  const type = pieceType(piece)
  if (type === 'k') {
    if (color === 'w') {
      chess.castling.wK = false
      chess.castling.wQ = false
    } else {
      chess.castling.bK = false
      chess.castling.bQ = false
    }
  }
  if (type === 'r') {
    if (color === 'w') {
      if (from === 0) chess.castling.wQ = false
      if (from === 7) chess.castling.wK = false
    } else {
      if (from === 56) chess.castling.bQ = false
      if (from === 63) chess.castling.bK = false
    }
  }
  if (to === 0) chess.castling.wQ = false
  if (to === 7) chess.castling.wK = false
  if (to === 56) chess.castling.bQ = false
  if (to === 63) chess.castling.bK = false
}

/** Move a piece without spending the turn. Then resolve a trap on the destination. */
export function relocatePiece(
  state: AbilityChessState,
  from: Square,
  to: Square,
): AbilityChessState {
  const piece = state.chess.board[from]
  if (!piece || from === to) return state
  let next = cloneAbilityState(state)
  clearCastling(next.chess, piece, from, to)
  next.chess.board[from] = null
  next.chess.board[to] = piece
  next = migrateEffects(next, from, to, null)
  return resolveTrap(next, to)
}

export function resolveTrap(
  state: AbilityChessState,
  sq: Square,
): AbilityChessState {
  const trap = effectsAt(state, sq).find((e) => e.typeId === TRAP_TYPE)
  if (!trap) return state
  const piece = state.chess.board[sq]
  if (!piece) return state
  const owner = (trap.payload as TrapPayload).owner
  if (pieceColor(piece) === owner) return state
  if (hasArmor(state, sq)) return state
  const next = cloneAbilityState(state)
  next.energy[owner] = grantCaptureEnergy(next.energy[owner], piece)
  next.chess.board[sq] = null
  delete next.effectsBySquare[sq]
  return next
}

/** One square beyond the attacker's origin, away from the target. Knights stay. */
export function knockbackSquare(from: Square, to: Square): Square | null {
  const df = squareFile(to) - squareFile(from)
  const dr = squareRank(to) - squareRank(from)
  const adf = Math.abs(df)
  const adr = Math.abs(dr)
  if (adf === 0 && adr === 0) return null
  if ((adf === 1 && adr === 2) || (adf === 2 && adr === 1)) return null
  if (adf !== 0 && adr !== 0 && adf !== adr) return null
  const nf = squareFile(from) - Math.sign(df)
  const nr = squareRank(from) - Math.sign(dr)
  if (!onBoard(nf, nr)) return null
  return makeSquare(nf, nr)
}

export function canKnockbackTo(
  state: AbilityChessState,
  sq: Square,
): boolean {
  return state.chess.board[sq] === null && !hasWall(state, sq)
}

export function isLeapLanding(
  state: AbilityChessState,
  from: Square,
  to: Square,
): boolean {
  const df = squareFile(to) - squareFile(from)
  const dr = squareRank(to) - squareRank(from)
  const adf = Math.abs(df)
  const adr = Math.abs(dr)
  if (adf === 0 && adr === 0) return false
  if (adf !== 0 && adr !== 0 && adf !== adr) return false
  const steps = Math.max(adf, adr)
  if (steps < 2) return false
  const stepF = Math.sign(df)
  const stepR = Math.sign(dr)
  const obs = makeSquare(
    squareFile(from) + stepF * (steps - 1),
    squareRank(from) + stepR * (steps - 1),
  )
  if (!isObstacle(state, obs)) return false
  for (let i = 1; i < steps - 1; i++) {
    const sq = makeSquare(
      squareFile(from) + stepF * i,
      squareRank(from) + stepR * i,
    )
    if (!isClear(state, sq)) return false
  }
  return state.chess.board[to] === null && !hasWall(state, to)
}

function isObstacle(state: AbilityChessState, sq: Square): boolean {
  return (
    state.chess.board[sq] !== null || hasWall(state, sq) || hasTrap(state, sq)
  )
}

function isClear(state: AbilityChessState, sq: Square): boolean {
  return (
    state.chess.board[sq] === null && !hasWall(state, sq) && !hasTrap(state, sq)
  )
}

export function adjacent(a: Square, b: Square): boolean {
  const df = Math.abs(squareFile(a) - squareFile(b))
  const dr = Math.abs(squareRank(a) - squareRank(b))
  return df <= 1 && dr <= 1 && !(df === 0 && dr === 0)
}

export function flipPiece(piece: Piece): Piece {
  return (opposite(pieceColor(piece)) + pieceType(piece)) as Piece
}

export function swapSquares(
  state: AbilityChessState,
  a: Square,
  b: Square,
): AbilityChessState {
  const next = cloneAbilityState(state)
  const pa = next.chess.board[a]
  const pb = next.chess.board[b]
  if (!pa || !pb) return state
  clearCastling(next.chess, pa, a, b)
  clearCastling(next.chess, pb, b, a)
  next.chess.board[a] = pb
  next.chess.board[b] = pa

  const ea = next.effectsBySquare[a] ?? []
  const eb = next.effectsBySquare[b] ?? []
  const aStay = ea.filter((e) => !e.migrateWithPiece)
  const aMove = ea.filter((e) => e.migrateWithPiece)
  const bStay = eb.filter((e) => !e.migrateWithPiece)
  const bMove = eb.filter((e) => e.migrateWithPiece)
  const atA = [...aStay, ...bMove]
  const atB = [...bStay, ...aMove]
  if (atA.length > 0) next.effectsBySquare[a] = atA
  else delete next.effectsBySquare[a]
  if (atB.length > 0) next.effectsBySquare[b] = atB
  else delete next.effectsBySquare[b]

  if (next.forcedMove) {
    if (next.forcedMove.square === a) {
      next.forcedMove = { ...next.forcedMove, square: b }
    } else if (next.forcedMove.square === b) {
      next.forcedMove = { ...next.forcedMove, square: a }
    }
  }

  const map = next.effectsBySquare
  for (const key of Object.keys(map)) {
    const sq = Number(key) as Square
    const list = map[sq]
    if (!list) continue
    map[sq] = list.map((e) => {
      const payload = e.payload
      if (!payload || typeof payload !== 'object' || !('partner' in payload)) {
        return e
      }
      const partner = (payload as { partner: Square }).partner
      if (partner === a) {
        return { ...e, payload: { ...payload, partner: b } }
      }
      if (partner === b) {
        return { ...e, payload: { ...payload, partner: a } }
      }
      return e
    })
  }
  return next
}

/** Drop a piece and its migrating effects. Terrain on the square stays. */
export function removePiece(
  state: AbilityChessState,
  sq: Square,
): AbilityChessState {
  const next = cloneAbilityState(state)
  next.chess.board[sq] = null
  const stay = (next.effectsBySquare[sq] ?? []).filter((e) => !e.migrateWithPiece)
  if (stay.length > 0) next.effectsBySquare[sq] = stay
  else delete next.effectsBySquare[sq]
  return next
}

/** Armor and clones count the opponent's completed turns. Silence counts the owner's. */
export function tickDurations(
  state: AbilityChessState,
  mover: Color,
): AbilityChessState {
  const next = cloneAbilityState(state)
  if (next.silence[mover] > 0) next.silence[mover] -= 1

  const squares = Object.keys(next.effectsBySquare).map((k) => Number(k) as Square)
  for (const sq of squares) {
    const list = [...(next.effectsBySquare[sq] ?? [])]
    let removePiece = false
    const kept = []
    for (const effect of list) {
      if (effect.typeId === ARMOR_TYPE) {
        const payload = effect.payload as ArmorPayload
        if (payload.owner === mover) {
          kept.push(effect)
          continue
        }
        const left = payload.left - 1
        if (left > 0) kept.push({ ...effect, payload: { ...payload, left } })
        continue
      }
      if (effect.typeId === CLONE_TYPE) {
        const payload = effect.payload as ClonePayload
        if (payload.owner === mover) {
          kept.push(effect)
          continue
        }
        const left = payload.left - 1
        if (left > 0) {
          kept.push({ ...effect, payload: { ...payload, left } })
        } else {
          removePiece = true
        }
        continue
      }
      kept.push(effect)
    }
    if (removePiece) {
      next.chess.board[sq] = null
      const stay = kept.filter((e) => !e.migrateWithPiece)
      if (stay.length > 0) next.effectsBySquare[sq] = stay
      else delete next.effectsBySquare[sq]
    } else if (kept.length > 0) {
      next.effectsBySquare[sq] = kept
    } else {
      delete next.effectsBySquare[sq]
    }
  }
  return next
}

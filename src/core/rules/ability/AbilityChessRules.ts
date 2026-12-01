import type { GameRules, GameStatus } from '../../types'
import { findKing } from '../chess/attack'
import { parseFen } from '../chess/fen'
import { applyMove, generateLegalMoves, movesEqual } from '../chess/moves'
import type { ChessMove, Color, Square } from '../chess/types'
import { makeSquare, opposite, pieceColor, squareFile, squareRank } from '../chess/types'
import { AbilityCatalog, defaultCatalog } from './catalog'
import {
  ABILITY_COSTS,
  DEFAULT_BATTLE_DECK,
  ENERGY_CAP,
  ENERGY_PER_MOVE,
  STARTING_ENERGY,
} from './config'
import { handIds, rotatePlayed } from './deck'
import { SHIELD_TYPE } from './effects/shield'
import { grantCaptureEnergy, grantMoveEnergy } from './EnergyService'
import {
  filterMovesThroughEffects,
  occupancyFromEffects,
  resolveCapture,
  tickEffectsForSide,
} from './hooks/pipeline'
import {
  canKnockbackTo,
  knockbackSquare,
  relocatePiece,
  resolveTrap,
  tickDurations,
} from './pieceOps'
import { cloneAbilityState, effectsAt, migrateEffects, removeEffectsOfType } from './state'
import type { AbilityChessState, AbilityId, PlayerAction } from './types'

export interface AbilityRulesOptions {
  decks?: { w: AbilityId[]; b: AbilityId[] }
}

function capturedSquare(move: ChessMove): Square | null {
  if (move.isEnPassant) {
    return makeSquare(squareFile(move.to), squareRank(move.from))
  }
  if (move.capture) return move.to
  return null
}

function passTurn(state: AbilityChessState, mover: Color): AbilityChessState {
  const next = cloneAbilityState(state)
  next.chess.turn = opposite(mover)
  next.chess.epSquare = null
  next.chess.halfmove += 1
  if (mover === 'b') next.chess.fullmove += 1
  return next
}

function sameSquares(a: Square[], b: Square[]): boolean {
  return a.length === b.length && a.every((sq, i) => sq === b[i])
}

export class AbilityChessRules
  implements GameRules<AbilityChessState, PlayerAction>
{
  private catalog: AbilityCatalog
  private decks: { w: AbilityId[]; b: AbilityId[] }

  constructor(
    catalog: AbilityCatalog = defaultCatalog,
    options: AbilityRulesOptions = {},
  ) {
    this.catalog = catalog
    this.decks = options.decks ?? {
      w: [...DEFAULT_BATTLE_DECK],
      b: [...DEFAULT_BATTLE_DECK],
    }
  }

  initialState(): AbilityChessState {
    return {
      chess: parseFen(),
      energy: { w: STARTING_ENERGY, b: STARTING_ENERGY },
      ring: { w: [...this.decks.w], b: [...this.decks.b] },
      effectsBySquare: {},
      pending: null,
      cancelled: null,
      silence: { w: 0, b: 0 },
      doubleMove: null,
    }
  }

  sideToMove(state: AbilityChessState): string {
    if (state.pending) {
      if (this.defenderCanCancel(state)) return opposite(state.pending.side)
      return state.pending.side
    }
    return state.chess.turn
  }

  defenderCanCancel(state: AbilityChessState): boolean {
    if (!state.pending || state.cancelled) return false
    if (state.pending.abilityId === 'cancel') return false
    const defender = opposite(state.pending.side)
    if (!handIds(state.ring[defender]).includes('cancel')) return false
    return state.energy[defender] >= ABILITY_COSTS.cancel
  }

  occupancy(state: AbilityChessState) {
    return occupancyFromEffects(state, this.catalog.allHandlers())
  }

  legalChessMoves(state: AbilityChessState): ChessMove[] {
    if (state.pending) return []
    const handlers = this.catalog.allHandlers()
    let moves = generateLegalMoves(state.chess, {
      occupancy: occupancyFromEffects(state, handlers),
      policy: 'king-capture',
      filterFrom: (from, generated) =>
        filterMovesThroughEffects(from, generated, state, handlers),
    })
    const order = state.doubleMove
    if (order && order.side === state.chess.turn) {
      moves = moves.filter((m) => m.from === order.square)
    }
    return moves
  }

  legalAbilityActions(state: AbilityChessState): PlayerAction[] {
    if (state.pending) return []
    const side = state.chess.turn as Color
    if (state.silence[side] > 0) return []
    if (state.doubleMove?.left === 1 && state.doubleMove.side === side) return []
    const actions: PlayerAction[] = []
    for (const id of handIds(state.ring[side])) {
      const plugin = this.catalog.get(id)
      if (!plugin || plugin.reaction) continue
      if (state.energy[side] < plugin.cost) continue
      if (plugin.arity === 0) {
        const target = { squares: [] as Square[] }
        if (plugin.canPlay(state, side, target)) {
          actions.push({ kind: 'ability', abilityId: id, target })
        }
        continue
      }
      if (plugin.arity === 1) {
        for (let sq = 0; sq < 64; sq++) {
          const target = { squares: [sq] }
          if (plugin.canPlay(state, side, target)) {
            actions.push({ kind: 'ability', abilityId: id, target })
          }
        }
        continue
      }
      for (let a = 0; a < 64; a++) {
        for (let b = 0; b < 64; b++) {
          if (a === b) continue
          const target = { squares: [a, b] }
          if (plugin.canPlay(state, side, target)) {
            actions.push({ kind: 'ability', abilityId: id, target })
          }
        }
      }
    }
    return actions
  }

  legalMoves(state: AbilityChessState): PlayerAction[] {
    if (this.status(state).kind !== 'playing') return []
    if (state.pending) {
      const actions: PlayerAction[] = [{ kind: 'pass' }]
      if (this.defenderCanCancel(state)) {
        actions.push({
          kind: 'ability',
          abilityId: 'cancel',
          target: { squares: [] },
        })
      }
      return actions
    }
    const chess: PlayerAction[] = this.legalChessMoves(state).map((move) => ({
      kind: 'chess' as const,
      move,
    }))
    return [...this.legalAbilityActions(state), ...chess]
  }

  private isLegal(state: AbilityChessState, action: PlayerAction): boolean {
    if (action.kind === 'pass') return state.pending !== null
    if (action.kind === 'chess') {
      return this.legalChessMoves(state).some((m) => movesEqual(m, action.move))
    }
    return this.legalMoves(state).some(
      (a) =>
        a.kind === 'ability' &&
        a.abilityId === action.abilityId &&
        sameSquares(a.target.squares, action.target.squares),
    )
  }

  apply(state: AbilityChessState, action: PlayerAction): AbilityChessState {
    if (!this.isLegal(state, action)) return state
    if (action.kind === 'pass') return this.resolvePending(state)
    if (action.kind === 'chess') return this.applyChess(state, action.move)
    if (state.pending && action.abilityId === 'cancel') return this.announceCancel(state)
    return this.announce(state, action)
  }

  private announce(
    state: AbilityChessState,
    action: Extract<PlayerAction, { kind: 'ability' }>,
  ): AbilityChessState {
    const side = state.chess.turn as Color
    const plugin = this.catalog.get(action.abilityId)
    if (!plugin) return state
    const next = cloneAbilityState(state)
    next.energy[side] = Math.max(0, next.energy[side] - plugin.cost)
    next.ring[side] = rotatePlayed(next.ring[side], action.abilityId)
    next.pending = {
      abilityId: action.abilityId,
      side,
      squares: [...action.target.squares],
    }
    next.cancelled = null
    return next
  }

  private announceCancel(state: AbilityChessState): AbilityChessState {
    if (!state.pending) return state
    const defender = opposite(state.pending.side)
    const plugin = this.catalog.get('cancel')
    if (!plugin) return state
    const next = cloneAbilityState(state)
    next.energy[defender] = Math.max(0, next.energy[defender] - plugin.cost)
    next.ring[defender] = rotatePlayed(next.ring[defender], 'cancel')
    next.cancelled = state.pending
    next.pending = { abilityId: 'cancel', side: defender, squares: [] }
    return next
  }

  private resolvePending(state: AbilityChessState): AbilityChessState {
    const pending = state.pending
    if (!pending) return state
    const next = cloneAbilityState(state)
    next.pending = null
    const skipped = next.cancelled
    next.cancelled = null
    if (skipped || pending.abilityId === 'cancel') return next
    const plugin = this.catalog.get(pending.abilityId)
    if (!plugin) return next
    return plugin.execute(next, pending.side, { squares: pending.squares })
  }

  private applyChess(state: AbilityChessState, move: ChessMove): AbilityChessState {
    const mover = state.chess.turn as Color
    const handlers = this.catalog.allHandlers()
    const capSq = capturedSquare(move)
    const outcome =
      capSq === null ? 'removeAndEnter' : resolveCapture(effectsAt(state, capSq), handlers)
    const firstHalf =
      state.doubleMove?.left === 2 && state.doubleMove.side === mover

    if (outcome === 'knockback' && capSq !== null) {
      let next = removeEffectsOfType(state, capSq, SHIELD_TYPE)
      const back = knockbackSquare(move.from, move.to)
      if (back !== null && canKnockbackTo(next, back)) {
        next = relocatePiece(next, move.from, back)
      }
      next = passTurn(next, mover)
      next.doubleMove = null
      next.energy[mover] = grantMoveEnergy(next.energy[mover], null)
      next = tickEffectsForSide(next, mover, handlers)
      next = tickDurations(next, mover)
      return next
    }

    const fullmoveBefore = state.chess.fullmove
    let next = cloneAbilityState(state)
    const captured = move.capture ?? null
    next.chess = applyMove(next.chess, move)
    next = migrateEffects(next, move.from, move.to, capSq)
    if (captured) {
      next.energy[mover] = grantCaptureEnergy(next.energy[mover], captured)
    }
    next = resolveTrap(next, move.to)

    const continued = this.continueDouble(
      next,
      mover,
      move.to,
      firstHalf === true,
      fullmoveBefore,
    )
    if (continued) return continued

    next.doubleMove = null
    next.energy[mover] = Math.min(ENERGY_CAP, next.energy[mover] + ENERGY_PER_MOVE)
    next = tickEffectsForSide(next, mover, handlers)
    next = tickDurations(next, mover)
    return next
  }

  private continueDouble(
    state: AbilityChessState,
    mover: Color,
    landed: Square,
    firstHalf: boolean,
    fullmoveBefore: number,
  ): AbilityChessState | null {
    if (!firstHalf) return null
    const next = cloneAbilityState(state)
    next.chess.turn = mover
    next.chess.fullmove = fullmoveBefore
    const piece = next.chess.board[landed]
    const alive = Boolean(piece && pieceColor(piece) === mover)
    if (alive) {
      next.doubleMove = { side: mover, square: landed, left: 1 }
      if (this.legalChessMoves(next).length > 0) return next
    }
    next.doubleMove = null
    next.chess.turn = opposite(mover)
    next.chess.fullmove = mover === 'b' ? fullmoveBefore + 1 : fullmoveBefore
    return null
  }

  status(state: AbilityChessState): GameStatus {
    const whiteKing = findKing(state.chess, 'w')
    const blackKing = findKing(state.chess, 'b')
    if (whiteKing === null) {
      return { kind: 'won', winner: 'b', reason: 'king-capture' }
    }
    if (blackKing === null) {
      return { kind: 'won', winner: 'w', reason: 'king-capture' }
    }
    if (state.pending) return { kind: 'playing' }

    const moves = this.legalChessMoves(state)
    if (moves.length === 0) {
      const winner = opposite(state.chess.turn as Color)
      return { kind: 'won', winner, reason: 'no-moves' }
    }
    return { kind: 'playing' }
  }

  getCatalog(): AbilityCatalog {
    return this.catalog
  }
}

export const abilityChessRules = new AbilityChessRules()

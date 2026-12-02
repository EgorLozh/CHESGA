import type { OccupancyQuery } from '../../chessCore/occupancy'
import { bindDefaultOccupancy } from '../../chessCore/occupancy'
import type { ChessMove, Color, Square } from '../../chess/types'
import { pieceColor } from '../../chess/types'
import { cloneAbilityState, effectsAt } from '../state'
import type {
  AbilityChessState,
  CaptureContext,
  CaptureOutcome,
  EffectHandler,
  EffectInstance,
} from '../types'

export function occupancyFromEffects(
  state: AbilityChessState,
  handlers: EffectHandler[],
): OccupancyQuery {
  const base = bindDefaultOccupancy(state.chess)
  const byType = new Map(handlers.map((h) => [h.typeId, h]))
  return {
    blocksTraversal(square) {
      const effects = effectsAt(state, square)
      for (const e of effects) {
        const h = byType.get(e.typeId)
        if (h?.occupancy?.blocksTraversal?.(square, effects)) return true
      }
      return base.blocksTraversal(square)
    },
    land(square, color) {
      const effects = effectsAt(state, square)
      for (const e of effects) {
        const h = byType.get(e.typeId)
        if (h?.occupancy?.blocksLanding?.(square, effects)) {
          return { allowed: false, capture: null }
        }
      }
      return base.land(square, color)
    },
  }
}

export function filterMovesThroughEffects(
  from: Square,
  moves: ChessMove[],
  state: AbilityChessState,
  handlers: EffectHandler[],
): ChessMove[] {
  const effects = effectsAt(state, from)
  const occupancy = occupancyFromEffects(state, handlers)
  const ctx = { state, occupancy }
  let current = moves
  for (const h of handlers) {
    if (h.replacesMoves && h.filterMoves) {
      current = h.filterMoves(from, effects, current, ctx)
    }
  }
  for (const h of handlers) {
    if (h.replacesMoves || !h.filterMoves) continue
    current = h.filterMoves(from, effects, current, ctx)
  }
  return current
}

export function resolveCapture(
  targetEffects: AbilityChessState['effectsBySquare'][Square],
  handlers: EffectHandler[],
): CaptureOutcome {
  const list = targetEffects ?? []
  for (const h of handlers) {
    const outcome = h.resolveCapture?.(list)
    if (outcome) return outcome
  }
  return 'removeAndEnter'
}

export function interceptRemoval(
  effects: EffectInstance[],
  handlers: EffectHandler[],
): 'lastBreath' | null {
  for (const h of handlers) {
    if (
      h.interceptRemoval === 'lastBreath' &&
      effects.some((e) => e.typeId === h.typeId)
    ) {
      return 'lastBreath'
    }
  }
  return null
}

export function captureEnergyBonus(
  effects: EffectInstance[],
  handlers: EffectHandler[],
): number {
  let extra = 0
  for (const h of handlers) {
    extra += h.captureEnergyBonus?.(effects) ?? 0
  }
  return extra
}

export function runAfterCapture(
  state: AbilityChessState,
  ctx: CaptureContext,
  handlers: EffectHandler[],
): AbilityChessState {
  let next = state
  for (const h of handlers) {
    if (h.onAfterCapture) next = h.onAfterCapture(next, ctx)
  }
  return next
}

function casterOf(effect: EffectInstance): Color | null {
  const payload = effect.payload
  if (payload && typeof payload === 'object' && 'caster' in payload) {
    const c = (payload as { caster?: Color }).caster
    if (c === 'w' || c === 'b') return c
  }
  return null
}

export function tickEffectsForSide(
  state: AbilityChessState,
  side: Color,
  handlers: EffectHandler[],
): AbilityChessState {
  const byType = new Map(handlers.map((h) => [h.typeId, h]))
  const next = cloneAbilityState(state)
  const board = next.chess.board.slice()
  const effects: AbilityChessState['effectsBySquare'] = {}

  for (const key of Object.keys(next.effectsBySquare)) {
    const sq = Number(key) as Square
    const piece = board[sq]
    const list = next.effectsBySquare[sq] ?? []
    const ticked: EffectInstance[] = []
    let killOccupant = false

    for (const effect of list) {
      if (effect.migrateWithPiece && !piece) continue
      const owner = piece ? pieceColor(piece) : null
      const handler = byType.get(effect.typeId)

      let shouldTick = false
      if (handler?.tickOn === 'nonCaster') {
        const caster = casterOf(effect)
        shouldTick = Boolean(caster && caster !== side)
      } else if (handler?.tickOn === 'pieceOwner') {
        shouldTick = owner === side
      } else if (handler?.onTurnEnd && owner === side) {
        shouldTick = true
      }

      if (effect.migrateWithPiece && owner !== side && !shouldTick) {
        ticked.push(effect)
        continue
      }

      if (shouldTick && handler?.onTurnEnd) {
        const kept = handler.onTurnEnd(effect)
        if (kept) ticked.push(kept)
        else if (handler.onExpire === 'killOccupant') killOccupant = true
      } else {
        ticked.push(effect)
      }
    }

    if (killOccupant) {
      board[sq] = null
      const stay = ticked.filter((e) => !e.migrateWithPiece)
      if (stay.length > 0) effects[sq] = stay
    } else if (ticked.length > 0) {
      effects[sq] = ticked
    }
  }

  next.chess.board = board
  next.effectsBySquare = effects
  return next
}

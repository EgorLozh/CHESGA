import type { ChessMove, ChessState, Color, Square } from '../chess/types'

export type AbilityId = string

export type OverlayKind =
  | 'shield'
  | 'armor'
  | 'freeze'
  | 'wall'
  | 'trap'
  | 'clone'

export interface EffectInstance {
  typeId: string
  remainingTurns?: number
  migrateWithPiece: boolean
  payload?: unknown
}

/** A card that has been paid for and shown, but not resolved yet. */
export interface AnnouncedCard {
  abilityId: AbilityId
  side: Color
  squares: Square[]
}

export interface DoubleMoveOrder {
  side: Color
  square: Square
  /** 2 — the pair has not started. 1 — one move already made. */
  left: 1 | 2
}

export interface AbilityChessState {
  chess: ChessState
  energy: { w: number; b: number }
  /** Circular deck. The hand is the prefix of length min(4, cards). */
  ring: { w: AbilityId[]; b: AbilityId[] }
  effectsBySquare: Partial<Record<Square, EffectInstance[]>>
  pending: AnnouncedCard | null
  /** Set when pending is Cancel aimed at this card. The original effect must not resolve. */
  cancelled: AnnouncedCard | null
  /** Turns on which that side cannot play cards. Cancel during the opponent's turn still works. */
  silence: { w: number; b: number }
  doubleMove: DoubleMoveOrder | null
}

export type TargetPayload = { squares: Square[] }

export type PlayerAction =
  | { kind: 'chess'; move: ChessMove }
  | { kind: 'ability'; abilityId: AbilityId; target: TargetPayload }
  | { kind: 'pass' }

export interface TargetContext {
  state: AbilityChessState
  side: Color
  square: Square
}

export interface Specification {
  matches(ctx: TargetContext): boolean
}

export interface AbilityView {
  title: string
  description: string
  overlay?: OverlayKind
}

export interface AbilityPlugin {
  id: AbilityId
  cost: number
  /** How many board squares the card asks for. */
  arity: 0 | 1 | 2
  /** Playable only while the opponent's card is announced. */
  reaction?: boolean
  view: AbilityView
  canPlay(state: AbilityChessState, side: Color, target: TargetPayload): boolean
  execute(
    state: AbilityChessState,
    side: Color,
    target: TargetPayload,
  ): AbilityChessState
}

export type StackPolicy = 'refresh' | 'replace' | 'reject'

export type CaptureOutcome = 'removeAndEnter' | 'knockback'

export interface EffectHandler {
  typeId: string
  view?: { overlay: OverlayKind }
  stack: StackPolicy
  occupancy?: {
    blocksTraversal?(square: Square, effects: EffectInstance[]): boolean
    blocksLanding?(square: Square, effects: EffectInstance[]): boolean
  }
  filterMoves?(
    from: Square,
    effectsOnFrom: EffectInstance[],
    moves: ChessMove[],
  ): ChessMove[]
  resolveCapture?(targetEffects: EffectInstance[]): CaptureOutcome | null
  onTurnEnd?(effect: EffectInstance): EffectInstance | null
}

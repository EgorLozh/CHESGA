import type {
  ChessMove,
  ChessState,
  Color,
  Piece,
  PieceType,
  Square,
} from '../chess/types'
import type { OccupancyQuery } from '../chessCore/occupancy'

export type AbilityId = string

export type OverlayKind =
  | 'shield'
  | 'armor'
  | 'freeze'
  | 'wall'
  | 'trap'
  | 'clone'
  | 'link'
  | 'werewolf'
  | 'curse'
  | 'doomed'
  | 'fireball'
  | 'ghost'
  | 'sage'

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
  pieceType?: PieceType
}

export interface ForcedMove {
  side: Color
  square: Square
  /** 2 — the pair has not started. 1 — one move already made. */
  left: 1 | 2
  /** After the move, remove the piece (ghost last breath). */
  expireAfter?: boolean
  piece?: Piece
  /** Finish this side's turn after lastBreath (the capturer). */
  resumeSide?: Color
}

export interface CaptureContext {
  square: Square
  captured: Piece
  capturedEffects: EffectInstance[]
  killerSquare: Square
  killerFrom: Square
  mover: Color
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
  forcedMove: ForcedMove | null
}

export type TargetPayload = { squares: Square[]; pieceType?: PieceType }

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
  /** After the square, the player picks a piece type (not a board square). */
  picksPieceType?: boolean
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

export type EffectPolarity = 'buff' | 'debuff' | 'terrain'

export type TickOn = 'pieceOwner' | 'nonCaster'

export type ExpireAction = 'drop' | 'killOccupant'

export interface MoveFilterContext {
  state: AbilityChessState
  occupancy: OccupancyQuery
}

export interface EffectHandler {
  typeId: string
  view?: { overlay: OverlayKind }
  stack: StackPolicy
  polarity?: EffectPolarity
  dispellable?: boolean
  tickOn?: TickOn
  onExpire?: ExpireAction
  replacesMoves?: boolean
  interceptRemoval?: 'lastBreath'
  occupancy?: {
    blocksTraversal?(square: Square, effects: EffectInstance[]): boolean
    blocksLanding?(square: Square, effects: EffectInstance[]): boolean
  }
  filterMoves?(
    from: Square,
    effectsOnFrom: EffectInstance[],
    moves: ChessMove[],
    ctx: MoveFilterContext,
  ): ChessMove[]
  resolveCapture?(targetEffects: EffectInstance[]): CaptureOutcome | null
  onTurnEnd?(effect: EffectInstance): EffectInstance | null
  onAfterCapture?(
    state: AbilityChessState,
    ctx: CaptureContext,
  ): AbilityChessState
  captureEnergyBonus?(effects: EffectInstance[]): number
}

/** Types a werewolf card may copy. King is excluded. */
export const SHAPESHIFT_TYPES: PieceType[] = ['p', 'n', 'b', 'r', 'q']

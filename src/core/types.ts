/** Shared core contracts — game-agnostic. */

export type GameStatusKind = 'playing' | 'won' | 'draw'

export interface GameStatus {
  kind: GameStatusKind
  /** Winner side key when kind === 'won' (e.g. 'w' | 'b'). */
  winner?: string
  reason?: string
}

export interface GameRules<TState, TMove> {
  initialState(): TState
  legalMoves(state: TState): TMove[]
  apply(state: TState, move: TMove): TState
  status(state: TState): GameStatus
  /** Side to move key (e.g. 'w' | 'b'). */
  sideToMove(state: TState): string
}

export interface Evaluator<TState> {
  /** Higher is better for the side to move. */
  evaluate(state: TState): number
}

export interface Player<TState, TMove> {
  readonly id: string
  requestMove(state: TState, legal: TMove[]): Promise<TMove>
  /** Optional: cancel an in-flight request (new game / unmount). */
  cancel?(): void
}

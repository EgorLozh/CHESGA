import type { GameRules, GameStatus, Player } from '../types'

export interface SessionSnapshot<TState, TMove> {
  state: TState
  status: GameStatus
  legalMoves: TMove[]
  sideToMove: string
  /** Player id that should move now (if playing). */
  activePlayerId: string | null
}

export type SessionListener<TState, TMove> = (
  snapshot: SessionSnapshot<TState, TMove>,
) => void

export interface GameSessionOptions<TState, TMove> {
  rules: GameRules<TState, TMove>
  /** Map side key → player. */
  players: Record<string, Player<TState, TMove>>
}

/**
 * Orchestrates a turn-based game. Framework-agnostic.
 */
export class GameSession<TState, TMove> {
  private rules: GameRules<TState, TMove>
  private players: Record<string, Player<TState, TMove>>
  private state: TState
  private listeners = new Set<SessionListener<TState, TMove>>()
  private running = false
  private generation = 0
  private overrideStatus: GameStatus | null = null

  constructor(options: GameSessionOptions<TState, TMove>) {
    this.rules = options.rules
    this.players = options.players
    this.state = this.rules.initialState()
  }

  getSnapshot(): SessionSnapshot<TState, TMove> {
    const status = this.overrideStatus ?? this.rules.status(this.state)
    const side = this.rules.sideToMove(this.state)
    const legalMoves =
      status.kind === 'playing' ? this.rules.legalMoves(this.state) : []
    return {
      state: this.state,
      status,
      legalMoves,
      sideToMove: side,
      activePlayerId:
        status.kind === 'playing' ? (this.players[side]?.id ?? null) : null,
    }
  }

  subscribe(listener: SessionListener<TState, TMove>): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshot())
    return () => this.listeners.delete(listener)
  }

  private emit(): void {
    const snap = this.getSnapshot()
    for (const l of this.listeners) l(snap)
  }

  /** Restart with optional new player map. */
  reset(players?: Record<string, Player<TState, TMove>>): void {
    this.stop()
    this.overrideStatus = null
    if (players) this.players = players
    this.state = this.rules.initialState()
    this.emit()
    void this.start()
  }

  /** End the game immediately. `loser` is the side key (e.g. 'w'). */
  forfeit(loser: string, reason = 'timeout'): void {
    const winner =
      Object.keys(this.players).find((k) => k !== loser) ??
      (loser === 'w' ? 'b' : 'w')
    this.overrideStatus = { kind: 'won', winner, reason }
    this.stop()
    this.emit()
  }

  stop(): void {
    this.running = false
    this.generation++
    for (const p of Object.values(this.players)) {
      p.cancel?.()
    }
  }

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    const gen = ++this.generation

    while (this.running && gen === this.generation) {
      const status = this.rules.status(this.state)
      if (status.kind !== 'playing') {
        this.running = false
        this.emit()
        return
      }

      const side = this.rules.sideToMove(this.state)
      const player = this.players[side]
      if (!player) {
        this.running = false
        throw new Error(`No player for side ${side}`)
      }

      const legal = this.rules.legalMoves(this.state)
      this.emit()

      let move: TMove
      try {
        move = await player.requestMove(this.state, legal)
      } catch {
        // cancelled
        return
      }

      if (!this.running || gen !== this.generation) return

      // Validate move is in legal list by reference equality fallback:
      // callers should pass a move from `legal`.
      this.state = this.rules.apply(this.state, move)
      this.emit()
    }
  }
}
